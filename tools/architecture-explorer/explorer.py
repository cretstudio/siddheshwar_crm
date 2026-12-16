#!/usr/bin/env python3
"""Portable offline architecture explorer. Scans source without importing/executing it."""
import argparse, ast, datetime, hashlib, html, json, os, pathlib, re, subprocess, sys
from collections import Counter, deque
BASE=pathlib.Path(__file__).resolve().parent
EXCLUDED={'.git','node_modules','vendor','.next','dist','build','.venv','venv','coverage','.architecture-explorer','__pycache__','.idea','.cache','tools/architecture-explorer'}
EXTS={'.py','.js','.jsx','.ts','.tsx','.php','.sql','.yaml','.yml','.json','.tf','.dockerfile'}
SECRETS=re.compile(r'(^|/)(\.env(?:\..*)?|id_rsa|.*\.(?:pem|key|p12|pfx)|service-account\.json)$',re.I)
MAX_BYTES=1_000_000
class Graph:
 def __init__(self): self.nodes={};self.edges={};self.diagnostics=[];self.files=[];self.metrics={}
 def node(self,type,name,file='',line=0,**extra):
  id=f'{type}:{file}:{name}'; self.nodes[id]={'id':id,'type':type,'name':name,'file':file,'line':line,**extra};return id
 def edge(self,a,b,kind,file='',line=0,confidence='verified'):
  key=(a,b,kind,file,line);self.edges[key]={'from':a,'to':b,'type':kind,'file':file,'line':line,'confidence':confidence}
 def merge(self,raw):
  for n in raw.get('nodes',[]):self.nodes[n['id']]=n
  for e in raw.get('edges',[]):self.edges[(e['from'],e['to'],e['type'],e.get('file',''),e.get('line',0))]=e
  self.diagnostics.extend(raw.get('diagnostics',[]))
 def result(self,root):
  ns=sorted(self.nodes.values(),key=lambda x:x['id']);es=sorted(self.edges.values(),key=lambda x:(x['from'],x['to'],x['type']))
  return {'schemaVersion':'1.0','generator':'architecture-explorer 0.2.0','createdAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'repository':pathlib.Path(root).name,'nodes':ns,'edges':es,'diagnostics':self.diagnostics,'coverage':{'filesScanned':len(self.files),'files':self.files,'nodeTypes':dict(Counter(n['type'] for n in ns)),'relationships':len(es),'unresolvedEdges':sum(e['confidence']=='unresolved' for e in es),'limitations':['PHP route and migration extraction is lexical; dynamic registrations and table relationships may be missed.','JavaScript/TypeScript import and call detection uses syntax trees but does not resolve types or runtime dispatch.','No runtime execution, authorization policy verification or complete data-lineage guarantee.','Database schema inferred from migration/DDL declarations only.']}}

def discover(root,g):
 paths=[]
 for base,dirs,files in os.walk(root,followlinks=False):
  dirs[:]=sorted(d for d in dirs if d not in EXCLUDED and not (pathlib.Path(base)/d).is_symlink())
  for file in sorted(files):
   p=pathlib.Path(base)/file
   if p.is_symlink():continue
   rel=p.relative_to(root).as_posix()
   if rel == 'tools/architecture-explorer' or rel.startswith('tools/architecture-explorer/'):
    continue
   if SECRETS.search(rel):continue
   if p.suffix.lower() not in EXTS and file not in ('Dockerfile','docker-compose.yml','docker-compose.yaml'):continue
   try:
    if p.stat().st_size>MAX_BYTES:g.diagnostics.append({'file':rel,'message':'Excluded: file exceeds size cap'});continue
   except OSError:continue
   paths.append(rel)
 return paths

def py_scan(root,paths,g):
 for rel in paths:
  data=(root/rel).read_text(errors='replace');file_id=g.node('file',rel,rel,1)
  try:tree=ast.parse(data,filename=rel)
  except SyntaxError as e:g.diagnostics.append({'file':rel,'line':e.lineno,'message':'Python parse error: '+str(e)});continue
  def walk(node,owner):
   current=owner
   if isinstance(node,(ast.ClassDef,ast.FunctionDef,ast.AsyncFunctionDef)):
    typ='class' if isinstance(node,ast.ClassDef) else 'function';current=g.node(typ,node.name,rel,node.lineno);g.edge(owner,current,'declares',rel,node.lineno)
   if isinstance(node,(ast.Import,ast.ImportFrom)):
    names=[a.name for a in node.names] if isinstance(node,ast.Import) else [node.module or '']
    for name in names:
     target=g.node('module',name);g.edge(file_id,target,'imports',rel,node.lineno)
   if isinstance(node,ast.Call) and current!=file_id:
    try:txt=ast.unparse(node.func)[:140]
    except:txt='unknown-call'
    target=g.node('call',txt);g.edge(current,target,'calls_unresolved',rel,node.lineno,'unresolved')
   for child in ast.iter_child_nodes(node):walk(child,current)
  walk(tree,file_id)

def php_scan(root,paths,g):
 for rel in paths:
  data=(root/rel).read_text(errors='replace');fid=g.node('file',rel,rel,1)
  # Lexical candidates only; PHP dynamic dispatch and interpolated strings intentionally not verified.
  for m in re.finditer(r'\bRoute\s*::\s*(get|post|put|patch|delete|any|match)\s*\(\s*[\'\"]([^\'\"]+)[\'\"]',data,re.I):
   method=m.group(1).upper();p=m.group(2);line=data.count('\n',0,m.start())+1
   aid=g.node('api',method+' '+p,rel,line,method=method,path=p,framework='Laravel route declaration (registration unverified)');g.edge(fid,aid,'declares',rel,line)
  for m in re.finditer(r'\b(?:class|interface|trait)\s+(\w+)',data):
   line=data.count('\n',0,m.start())+1;cid=g.node('class',m.group(1),rel,line);g.edge(fid,cid,'declares',rel,line)
  for m in re.finditer(r'\bfunction\s+(\w+)\s*\(',data):
   line=data.count('\n',0,m.start())+1;cid=g.node('function',m.group(1),rel,line);g.edge(fid,cid,'declares',rel,line)
  for m in re.finditer(r'\bSchema\s*::\s*create\s*\(\s*[\'\"]([^\'\"]+)[\'\"]',data):
   line=data.count('\n',0,m.start())+1;t=g.node('table',m.group(1),rel,line);g.edge(fid,t,'creates_table',rel,line)

def sql_scan(root,paths,g):
 for rel in paths:
  data=(root/rel).read_text(errors='replace');fid=g.node('file',rel,rel,1)
  for m in re.finditer(r'\bCREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?[`\"]?([\w.]+)',data,re.I):
   line=data.count('\n',0,m.start())+1;t=g.node('table',m.group(1),rel,line);g.edge(fid,t,'creates_table',rel,line)

def infra_scan(root,paths,g):
 for rel in paths:
  if not any(x in rel.lower() for x in ['docker','compose','.tf','nginx','coolify']):continue
  fid=g.node('file',rel,rel,1);node=g.node('infrastructure',pathlib.Path(rel).name,rel,1);g.edge(fid,node,'describes',rel,1)

def next_scan(paths,g):
 def route_path(rel):
  parts=pathlib.PurePosixPath(rel).parts
  try: start=parts.index('app')+1
  except ValueError: return '/'
  segments=[]
  for part in parts[start:-1]:
   if part.startswith('(') and part.endswith(')'): continue
   if part.startswith('[[...') and part.endswith(']]'): part='*'+part[5:-2]
   elif part.startswith('[...') and part.endswith(']'): part='*'+part[4:-1]
   elif part.startswith('[') and part.endswith(']'): part=':'+part[1:-1]
   segments.append(part)
  return '/'+'/'.join(segments)
 for rel in paths:
  p=pathlib.PurePosixPath(rel)
  if len(p.parts)<2 or p.parts[0]!='app' or p.name not in {'page.tsx','page.ts','page.jsx','page.js','route.tsx','route.ts','route.jsx','route.js'}: continue
  fid=g.node('file',rel,rel,1); path=route_path(rel)
  if p.name.startswith('page.'):
   rid=g.node('route',path,rel,1,framework='Next.js App Router',kind='frontend-page');g.edge(fid,rid,'declares',rel,1)
  else:
   rid=g.node('api','API '+path,rel,1,framework='Next.js App Router',path=path,kind='route-handler');g.edge(fid,rid,'declares',rel,1)

def scan(root):
 g=Graph();paths=discover(root,g);g.files=paths
 py_scan(root,[p for p in paths if p.endswith('.py')],g)
 php_scan(root,[p for p in paths if p.endswith('.php')],g)
 sql_scan(root,[p for p in paths if p.endswith('.sql')],g)
 infra_scan(root,paths,g)
 next_scan(paths,g)
 js=[p for p in paths if pathlib.Path(p).suffix in {'.js','.jsx','.ts','.tsx'}]
 if js:
  script=BASE/'ts_scan.cjs'
  try:
   proc=subprocess.run(['node',str(script),str(root)],input=json.dumps(js),text=True,capture_output=True,timeout=50,check=False)
   if proc.returncode==0:g.merge(json.loads(proc.stdout))
   else:g.diagnostics.append({'message':'JS/TS syntax analyzer unavailable: '+proc.stderr[:300]})
  except Exception as e:g.diagnostics.append({'message':'JS/TS syntax analyzer unavailable: '+str(e)})
 return g.result(root)

def main():
 ap=argparse.ArgumentParser(description='Read-only codebase architecture scanner and offline HTML exporter')
 ap.add_argument('command',choices=['scan','export','validate']);ap.add_argument('repository',nargs='?',default='.');ap.add_argument('--out',default=None)
 a=ap.parse_args();root=pathlib.Path(a.repository).resolve();out=pathlib.Path(a.out).resolve() if a.out else root/'.architecture-explorer';out.mkdir(parents=True,exist_ok=True)
 if a.command=='validate':
  data=json.loads((out/'graph.json').read_text());ids={n['id'] for n in data['nodes']};bad=[e for e in data['edges'] if e['from'] not in ids or e['to'] not in ids];print(json.dumps({'valid':not bad,'danglingEdges':len(bad),'nodes':len(ids),'edges':len(data['edges'])}));sys.exit(bool(bad))
 data=scan(root);(out/'graph.json').write_text(json.dumps(data,indent=2,ensure_ascii=False),encoding='utf8')
 # Escape JS-in-HTML closure to avoid XSS while keeping unicode readable.
 payload=json.dumps(data,ensure_ascii=False).replace('<','\\u003c').replace('>','\\u003e').replace('&','\\u0026')
 template=(BASE/'viewer.html').read_text(encoding='utf8');(out/'index.html').write_text(template.replace('/*GRAPH_PAYLOAD*/',payload),encoding='utf8')
 print(json.dumps({'repository':str(root),'html':str(out/'index.html'),'graph':str(out/'graph.json'),'nodes':len(data['nodes']),'edges':len(data['edges']),'diagnostics':len(data['diagnostics'])},indent=2))
if __name__=='__main__':main()
