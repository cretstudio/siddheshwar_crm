'use strict';
// Uses TypeScript compiler API, not execution of project source.
const fs=require('fs'),path=require('path');
const root=path.resolve(process.argv[2]);
let ts;try{ts=require('typescript')}catch(e){try{ts=require(path.join(root,'node_modules','typescript'))}catch(_){try{const glob=require('child_process').execFileSync('npm',['root','-g'],{encoding:'utf8',timeout:5000}).trim();ts=require(path.join(glob,'typescript'))}catch(_){process.stderr.write('typescript compiler package missing; install locally or globally\n');process.exit(4)}}}
const paths=JSON.parse(fs.readFileSync(0,'utf8'));
const out={nodes:[],edges:[],diagnostics:[]};
function add(type,name,file,line,extra={}){const id=type+':'+file+':'+name;out.nodes.push({id,type,name,file,line,...extra});return id}
function edge(from,to,type,file,line,confidence='verified'){out.edges.push({from,to,type,file,line,confidence})}
for(const rel of paths){const full=path.resolve(root,rel);try{
 const data=fs.readFileSync(full,'utf8'); const kind=/\.tsx$/.test(rel)?ts.ScriptKind.TSX:/\.jsx$/.test(rel)?ts.ScriptKind.JSX:/\.ts$/.test(rel)?ts.ScriptKind.TS:ts.ScriptKind.JS;
 const sf=ts.createSourceFile(rel,data,ts.ScriptTarget.Latest,true,kind);
 const fileId=add('file',rel,rel,1);
 function line(n){return sf.getLineAndCharacterOfPosition(n.getStart(sf)).line+1}
 function visit(n,owner){
  if(ts.isImportDeclaration(n)&&ts.isStringLiteral(n.moduleSpecifier)){
   const spec=n.moduleSpecifier.text, target='module:'+spec;out.nodes.push({id:target,type:'module',name:spec,file:'',line:0});edge(fileId,target,'imports',rel,line(n))
  }
  if(ts.isClassDeclaration(n)&&n.name){const id=add('class',n.name.text,rel,line(n));edge(fileId,id,'declares',rel,line(n));owner=id}
  if((ts.isFunctionDeclaration(n)||ts.isMethodDeclaration(n)||ts.isArrowFunction(n)||ts.isFunctionExpression(n))){
   let name=n.name?.getText(sf);
   if(!name&&n.parent&&(ts.isVariableDeclaration(n.parent)||ts.isPropertyAssignment(n.parent)))name=n.parent.name.getText(sf);
   if(name){const id=add('function',name,rel,line(n));edge(owner||fileId,id,'declares',rel,line(n));owner=id}
  }
  if(ts.isCallExpression(n)){
   const expr=n.expression;let callee=expr.getText(sf).slice(0,150);
   if(owner){const tid='call:'+callee;out.nodes.push({id:tid,type:'call',name:callee,file:'',line:0});edge(owner,tid,'calls_unresolved',rel,line(n),'unresolved')}
   const method=ts.isPropertyAccessExpression(expr)?expr.name.text:'';
   const receiver=ts.isPropertyAccessExpression(expr)?expr.expression.getText(sf):'';
   const routeReceiver=/^(app|router|server|route|routes)$/i.test(receiver)||/(router|server|app)\b/i.test(receiver);
   if(routeReceiver&&['get','post','put','patch','delete','options','head','all'].includes(method)&&n.arguments.length&&ts.isStringLiteralLike(n.arguments[0])){
    const p=n.arguments[0].text; const rid=add('api',method.toUpperCase()+' '+p,rel,line(n),{method:method.toUpperCase(),path:p,framework:'express-compatible (verify router mounting)'});edge(fileId,rid,'declares',rel,line(n));
    if(n.arguments.length>1)for(const arg of n.arguments.slice(1)){const label=arg.getText(sf).slice(0,120);const hid='handler:'+rel+':'+label;out.nodes.push({id:hid,type:'handler',name:label,file:rel,line:line(arg)});edge(rid,hid,'handler',rel,line(arg),'inferred')}
   }
  }
  ts.forEachChild(n,c=>visit(c,owner))
 }
 visit(sf,fileId);
 for(const d of sf.parseDiagnostics){out.diagnostics.push({file:rel,line:sf.getLineAndCharacterOfPosition(d.start||0).line+1,message:ts.flattenDiagnosticMessageText(d.messageText,' ')})}
}catch(e){out.diagnostics.push({file:rel,message:String(e)})}}
process.stdout.write(JSON.stringify(out));
