"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Code2,
  Eraser,
  ImagePlus,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
  Unlink,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

interface RichTextEditorProps {
  value: string
  onChange: (value: string) => void
  className?: string
  editorClassName?: string
  onImageUpload?: (file: File) => Promise<string>
  maxLength?: number
  "aria-label"?: string
  "aria-required"?: boolean
  "aria-invalid"?: boolean
  "aria-describedby"?: string
}

const toggleCommands = [
  "bold",
  "italic",
  "underline",
  "strikeThrough",
  "insertUnorderedList",
  "insertOrderedList",
  "justifyLeft",
  "justifyCenter",
  "justifyRight",
  "justifyFull",
] as const

type ToggleCommand = (typeof toggleCommands)[number]

const initialFormats = Object.fromEntries(toggleCommands.map((command) => [command, false])) as Record<ToggleCommand, boolean>

const fontSizes = [
  ["Small", "2"],
  ["Normal", "3"],
  ["Large", "4"],
  ["Extra large", "5"],
  ["Huge", "6"],
] as const

const fontFamilies = ["Arial", "Georgia", "Times New Roman", "Courier New", "Verdana", "Trebuchet MS"]

const allowedRichTextTags = new Set([
  "a", "b", "blockquote", "br", "caption", "code", "col", "colgroup", "div", "em", "font", "h1", "h2", "h3", "h4", "h5", "h6", "hr", "i", "img", "li", "ol", "p", "pre", "s", "span", "strike", "strong", "table", "tbody", "td", "tfoot", "th", "thead", "tr", "u", "ul",
])
const removableRichTextTags = new Set(["iframe", "object", "script", "style"])

/**
 * Browsers preserve styles from copied content. A single copied list item can
 * otherwise carry thousands of Tailwind custom-property characters, which the
 * API counts even though the editor's visible-text counter does not.
 */
export function sanitizeRichTextHtml(html: string, additionalTags?: ReadonlySet<string>) {
  const parsed = new DOMParser().parseFromString(html, "text/html")

  const cleanChildren = (parent: ParentNode) => {
    Array.from(parent.childNodes).forEach((node) => {
      if (node.nodeType !== Node.ELEMENT_NODE) return
      const element = node as HTMLElement
      const tagName = element.tagName.toLowerCase()

      if (removableRichTextTags.has(tagName)) {
        element.remove()
        return
      }

      cleanChildren(element)

      if (!allowedRichTextTags.has(tagName) && !additionalTags?.has(tagName)) {
        element.replaceWith(...Array.from(element.childNodes))
        return
      }

      Array.from(element.attributes).forEach((attribute) => {
        const name = attribute.name.toLowerCase()
        const allowed =
          (tagName === "a" && ["href", "target", "rel"].includes(name)) ||
          (tagName === "font" && ["color", "face", "size"].includes(name)) ||
          (tagName === "img" && ["src", "alt", "width", "height"].includes(name)) ||
          ((tagName === "td" || tagName === "th") && ["colspan", "rowspan", "width", "height", "align", "valign"].includes(name)) ||
          (tagName === "th" && name === "scope") ||
          (tagName === "table" && ["border", "width", "cellspacing", "cellpadding", "align"].includes(name)) ||
          (tagName === "col" && ["span", "width"].includes(name))

        if (name === "style") {
          const { textAlign, backgroundColor } = element.style
          if (["left", "right", "center", "justify"].includes(textAlign)) element.setAttribute("style", `text-align: ${textAlign}`)
          else element.removeAttribute("style")
          // The color picker emits an inline background color for highlighted text.
          if (tagName === "span" && backgroundColor && CSS.supports("color", backgroundColor)) {
            element.style.backgroundColor = backgroundColor
          }
        } else if (!allowed) {
          element.removeAttribute(attribute.name)
        }
      })

      if (tagName === "a") {
        const href = element.getAttribute("href") || ""
        if (!/^(https?:\/\/|mailto:|tel:|\/|#)/i.test(href)) element.removeAttribute("href")
      }
    })
  }

  cleanChildren(parsed.body)

  // Underline color comes from the element that draws the line. Put the
  // underline inside colored text runs so each run uses its own color.
  for (const underline of parsed.body.querySelectorAll("u")) {
    if (!underline.querySelector("font[color]")) continue

    const walker = parsed.createTreeWalker(underline, NodeFilter.SHOW_TEXT)
    const textNodes: Text[] = []
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.parentElement?.closest("u") === underline) textNodes.push(node as Text)
    }

    for (const node of textNodes) {
      const run = parsed.createElement("u")
      node.replaceWith(run)
      run.append(node)
    }
    underline.replaceWith(...underline.childNodes)
  }

  return parsed.body.innerHTML
}

// A heading can hold the caret even when it is empty. Keep it at the document edge.
const hardEdgeTags = new Set(["table", "pre", "hr", "blockquote", "img", "ol", "ul"])
const headingSelector = "h1, h2, h3, h4, h5, h6"

function ensureEditableEdges(html: string) {
  const body = new DOMParser().parseFromString(html, "text/html").body
  const first = body.firstElementChild
  const last = body.lastElementChild
  if (first && hardEdgeTags.has(first.tagName.toLowerCase())) {
    const spacer = document.createElement("div")
    spacer.innerHTML = "<br>"
    body.insertBefore(spacer, body.firstChild)
  }
  if (last && hardEdgeTags.has(last.tagName.toLowerCase())) {
    const spacer = document.createElement("div")
    spacer.innerHTML = "<br>"
    body.appendChild(spacer)
  }
  return body.innerHTML
}

export function prepareRichTextHtml(html: string) {
  return ensureEditableEdges(sanitizeRichTextHtml(html))
}

export function trimRichTextHtml(html: string) {
  const parsed = new DOMParser().parseFromString(html, "text/html")
  const body = parsed.body

  const isEmptyNode = (node: Node): boolean => {
    if (node.nodeType === Node.TEXT_NODE) return !(node.textContent || "").trim()
    if (node.nodeType !== Node.ELEMENT_NODE) return false
    const element = node as HTMLElement
    const tag = element.tagName.toLowerCase()
    if (tag === "img") return false
    if (tag === "br" || tag === "hr") return true
    const children = Array.from(element.childNodes)
    if (!children.length) return true
    return children.every(isEmptyNode)
  }

  while (body.firstChild && isEmptyNode(body.firstChild)) body.removeChild(body.firstChild)
  while (body.lastChild && isEmptyNode(body.lastChild)) body.removeChild(body.lastChild)
  return body.innerHTML.trim()
}

function getCaretCharacterOffset(container: HTMLElement, selection: Selection | null) {
  if (!selection?.rangeCount) return -1
  const range = selection.getRangeAt(0)
  if (!container.contains(range.commonAncestorContainer)) return -1
  const clone = range.cloneRange()
  clone.selectNodeContents(container)
  clone.setEnd(range.endContainer, range.endOffset)
  return clone.toString().length
}

function setCaretCharacterOffset(container: HTMLElement, offset: number) {
  const selection = window.getSelection()
  if (!selection) return
  const range = document.createRange()
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT)
  let remaining = offset
  let node = walker.currentNode as Text | null

  while (walker.nextNode()) {
    node = walker.currentNode as Text
    const length = node.textContent?.length || 0
    if (remaining <= length) {
      range.setStart(node, remaining)
      range.collapse(true)
      selection.removeAllRanges()
      selection.addRange(range)
      return
    }
    remaining -= length
  }

  if (node && node.nodeType === Node.TEXT_NODE) {
    range.setStart(node, node.textContent?.length || 0)
  } else {
    range.selectNodeContents(container)
    range.collapse(false)
  }
  range.collapse(true)
  selection.removeAllRanges()
  selection.addRange(range)
}

export function isEmbeddedRichText(html: string) {
  return (
    /^\s*(<!doctype\s+html|<html\b)/i.test(html) ||
    /<(head|body)\b/i.test(html) ||
    /<style\b/i.test(html) ||
    /&lt;!doctype\s+html/i.test(html) ||
    /&lt;html\b/i.test(html) ||
    /&lt;(head|body)\b/i.test(html) ||
    /&lt;style\b/i.test(html) ||
    /&lt;table\b/i.test(html)
  )
}

export function decodeRichTextEntities(value: string) {
  if (!/&(lt|gt|amp|quot|#039|#39|nbsp);/i.test(value)) return value
  const container = document.createElement("div")
  container.innerHTML = value
  return container.textContent || ""
}

export function sanitizeEmbeddedRichTextHtml(html: string) {
  const parsed = new DOMParser().parseFromString(html, "text/html")
  parsed.querySelectorAll("script, iframe, object, embed, link, base, template, meta, title").forEach((element) => element.remove())
  parsed.querySelectorAll("*").forEach((element) => {
    Array.from(element.attributes).forEach((attribute) => {
      if (/^on/i.test(attribute.name)) element.removeAttribute(attribute.name)
    })
  })
  parsed.querySelectorAll("a[href]").forEach((element) => {
    const href = element.getAttribute("href") || ""
    if (/^\s*javascript:/i.test(href)) element.removeAttribute("href")
  })
  return `<!DOCTYPE html>${parsed.documentElement.outerHTML}`
}

export function EmbeddedHtmlPreview({ value }: { value: string }) {
  const frameRef = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState(240)

  const updateHeight = () => {
    const doc = frameRef.current?.contentDocument
    if (!doc?.body) return
    const nextHeight = Math.min(640, Math.max(240, doc.body.scrollHeight + 24))
    setHeight((current) => (current === nextHeight ? current : nextHeight))
  }

  return (
    <iframe
      ref={frameRef}
      title="Rendered rich text"
      sandbox="allow-same-origin"
      srcDoc={value}
      className="w-full overflow-hidden rounded-xl border border-slate-200 bg-white"
      style={{ height }}
      onLoad={updateHeight}
    />
  )
}

export function RichTextEditor({
  value,
  onChange,
  className,
  editorClassName,
  onImageUpload,
  maxLength,
  "aria-label": ariaLabel = "Rich text editor",
  "aria-required": ariaRequired,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null)
  const imageInputRef = useRef<HTMLInputElement>(null)
  const savedRangeRef = useRef<Range | null>(null)
  const [activeFormats, setActiveFormats] = useState(initialFormats)
  const [textStyle, setTextStyle] = useState("p")
  const [showHighlightEditor, setShowHighlightEditor] = useState(false)
  const [highlightRange, setHighlightRange] = useState<Range | null>(null)
  const [highlightColor, setHighlightColor] = useState("#fef08a")
  const [showLinkEditor, setShowLinkEditor] = useState(false)
  const [linkUrl, setLinkUrl] = useState("")
  const [isUploadingImage, setIsUploadingImage] = useState(false)
  const [characterCount, setCharacterCount] = useState(0)
  const lastValidValueRef = useRef(value)

  const emitChange = useCallback(() => {
    const editor = editorRef.current
    const preparedValue = prepareRichTextHtml(editor?.innerHTML || "")

    if (maxLength && preparedValue.length > maxLength) {
      const previousOffset = editor ? getCaretCharacterOffset(editor, window.getSelection()) : -1
      if (editor) editor.innerHTML = lastValidValueRef.current
      setCharacterCount(lastValidValueRef.current.length)
      if (editor && previousOffset >= 0) setCaretCharacterOffset(editor, Math.min(previousOffset, lastValidValueRef.current.length))
      return
    }

    if (editor && editor.innerHTML !== preparedValue) {
      const previousOffset = getCaretCharacterOffset(editor, window.getSelection())
      editor.innerHTML = preparedValue
      lastValidValueRef.current = preparedValue
      if (previousOffset >= 0) setCaretCharacterOffset(editor, Math.min(previousOffset, preparedValue.length))
    } else {
      lastValidValueRef.current = preparedValue
    }
    setCharacterCount(preparedValue.length)
    onChange(preparedValue)
  }, [maxLength, onChange])

  const updateActiveFormats = useCallback(() => {
    const editor = editorRef.current
    const selection = window.getSelection()
    const anchorNode = selection?.focusNode

    if (!editor || !anchorNode || !editor.contains(anchorNode)) return
    if (selection?.rangeCount) {
      const range = selection.getRangeAt(0)
      if (editor.contains(range.commonAncestorContainer)) savedRangeRef.current = range.cloneRange()
    }
    const element = anchorNode instanceof Element ? anchorNode : anchorNode.parentElement
    const heading = element?.closest(headingSelector)
    setTextStyle(heading && editor.contains(heading) ? heading.tagName.toLowerCase() : "p")

    setActiveFormats(
      Object.fromEntries(toggleCommands.map((command) => [command, document.queryCommandState(command)])) as Record<ToggleCommand, boolean>
    )
  }, [])

  useEffect(() => {
    const editor = editorRef.current
    const preparedValue = prepareRichTextHtml(value)
    if (editor && editor.innerHTML !== preparedValue) {
      const previousOffset = getCaretCharacterOffset(editor, window.getSelection())
      editor.innerHTML = preparedValue
      if (previousOffset >= 0) setCaretCharacterOffset(editor, Math.min(previousOffset, preparedValue.length))
    }
    lastValidValueRef.current = preparedValue
    setCharacterCount(preparedValue.length)
    if (preparedValue !== value) onChange(preparedValue)
  }, [onChange, value])

  useEffect(() => {
    document.addEventListener("selectionchange", updateActiveFormats)
    return () => document.removeEventListener("selectionchange", updateActiveFormats)
  }, [updateActiveFormats])

  const restoreSelection = () => {
    const editor = editorRef.current
    const selection = window.getSelection()
    if (!editor || !selection) return
    const current = selection.rangeCount ? selection.getRangeAt(0) : null
    const range = current && editor.contains(current.commonAncestorContainer)
      ? current.cloneRange()
      : savedRangeRef.current
    editor.focus()
    if (range && editor.contains(range.commonAncestorContainer)) {
      selection.removeAllRanges()
      selection.addRange(range)
    }
  }

  const applyCommand = (command: string, commandValue?: string) => {
    restoreSelection()
    document.execCommand(command, false, commandValue)
    emitChange()
    updateActiveFormats()
  }

  const openHighlightEditor = () => {
    updateActiveFormats()
    const range = savedRangeRef.current
    setHighlightRange(range && !range.collapsed ? range.cloneRange() : null)
    setShowHighlightEditor(true)
  }

  const applyHighlight = () => {
    const editor = editorRef.current
    const selection = window.getSelection()
    const range = highlightRange
    if (!editor || !selection || !range || range.collapsed || !editor.contains(range.commonAncestorContainer)) return

    editor.focus()
    selection.removeAllRanges()
    selection.addRange(range)

    const previousCssMode = document.queryCommandState("styleWithCSS")
    document.execCommand("styleWithCSS", false, "true")
    try {
      if (!document.execCommand("hiliteColor", false, highlightColor)) {
        document.execCommand("backColor", false, highlightColor)
      }
    } finally {
      document.execCommand("styleWithCSS", false, String(previousCssMode))
    }

    emitChange()
    updateActiveFormats()
    setShowHighlightEditor(false)
  }

  const addLink = () => {
    const url = linkUrl.trim()
    if (!url) return
    const normalizedUrl = /^(https?:\/\/|mailto:|tel:|\/|#)/i.test(url) ? url : `https://${url}`
    applyCommand("createLink", normalizedUrl)
    setLinkUrl("")
    setShowLinkEditor(false)
  }

  const addImage = async (file?: File) => {
    if (!file || !onImageUpload) return
    setIsUploadingImage(true)
    try {
      const imageUrl = await onImageUpload(file)
      restoreSelection()
      document.execCommand("insertImage", false, imageUrl)
      emitChange()
    } finally {
      setIsUploadingImage(false)
      if (imageInputRef.current) imageInputRef.current.value = ""
    }
  }

  const iconButton = (command: ToggleCommand, label: string, icon: React.ReactNode) => (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      title={label}
      aria-label={label}
      aria-pressed={activeFormats[command]}
      className={cn("h-8 w-8", activeFormats[command] && "bg-slate-200 text-slate-950 hover:bg-slate-200")}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => applyCommand(command)}
    >
      {icon}
    </Button>
  )

  const actionButton = (label: string, icon: React.ReactNode, onClick: () => void) => (
    <Button type="button" size="icon" variant="ghost" title={label} aria-label={label} className="h-8 w-8" onMouseDown={(event) => event.preventDefault()} onClick={onClick}>
      {icon}
    </Button>
  )

  return (
    <div className={cn("overflow-hidden rounded-xl border bg-white", className)}>
      <div className="flex flex-wrap items-center gap-1 border-b bg-slate-50 p-2" role="toolbar" aria-label="Text formatting">
        <select
          className="h-8 rounded-md border bg-white px-2 text-xs"
          aria-label="Text style"
          value={textStyle}
          onMouseDown={updateActiveFormats}
          onChange={(event) => applyCommand("formatBlock", event.target.value)}
        >
          <option value="p">Paragraph</option>
          <option value="h1">Heading 1</option>
          <option value="h2">Heading 2</option>
          <option value="h3">Heading 3</option>
          <option value="h4">Heading 4</option>
          <option value="h5">Heading 5</option>
          <option value="h6">Heading 6</option>
        </select>
        <select className="h-8 rounded-md border bg-white px-2 text-xs" aria-label="Font family" defaultValue="Arial" onChange={(event) => applyCommand("fontName", event.target.value)}>
          {fontFamilies.map((font) => <option key={font} value={font} style={{ fontFamily: font }}>{font}</option>)}
        </select>
        <select className="h-8 rounded-md border bg-white px-2 text-xs" aria-label="Font size" defaultValue="3" onChange={(event) => applyCommand("fontSize", event.target.value)}>
          {fontSizes.map(([label, size]) => <option key={size} value={size}>{label}</option>)}
        </select>

        <span className="mx-1 h-6 w-px bg-border" />
        {iconButton("bold", "Bold", <Bold className="h-4 w-4" />)}
        {iconButton("italic", "Italic", <Italic className="h-4 w-4" />)}
        {iconButton("underline", "Underline", <Underline className="h-4 w-4" />)}
        {iconButton("strikeThrough", "Strikethrough", <Strikethrough className="h-4 w-4" />)}

        <label className="relative flex h-8 w-8 cursor-pointer items-center justify-center rounded-md hover:bg-slate-100" title="Text color">
          <span className="text-sm font-bold underline decoration-2">A</span>
          <input type="color" aria-label="Text color" className="absolute inset-0 cursor-pointer opacity-0" onChange={(event) => applyCommand("foreColor", event.target.value)} />
        </label>
        {actionButton(
          "Highlight color",
          <span className="rounded px-1 text-xs font-bold" style={{ backgroundColor: highlightColor }}>A</span>,
          openHighlightEditor,
        )}

        <span className="mx-1 h-6 w-px bg-border" />
        {iconButton("insertUnorderedList", "Bulleted list", <List className="h-4 w-4" />)}
        {iconButton("insertOrderedList", "Numbered list", <ListOrdered className="h-4 w-4" />)}
        {actionButton("Blockquote", <Quote className="h-4 w-4" />, () => applyCommand("formatBlock", "blockquote"))}
        {actionButton("Code block", <Code2 className="h-4 w-4" />, () => applyCommand("formatBlock", "pre"))}
        {actionButton("Horizontal line", <Minus className="h-4 w-4" />, () => applyCommand("insertHorizontalRule"))}

        <span className="mx-1 h-6 w-px bg-border" />
        {iconButton("justifyLeft", "Align left", <AlignLeft className="h-4 w-4" />)}
        {iconButton("justifyCenter", "Align center", <AlignCenter className="h-4 w-4" />)}
        {iconButton("justifyRight", "Align right", <AlignRight className="h-4 w-4" />)}
        {iconButton("justifyFull", "Justify", <AlignJustify className="h-4 w-4" />)}

        <span className="mx-1 h-6 w-px bg-border" />
        {actionButton("Add link", <LinkIcon className="h-4 w-4" />, () => setShowLinkEditor((current) => !current))}
        {actionButton("Remove link", <Unlink className="h-4 w-4" />, () => applyCommand("unlink"))}
        {onImageUpload && <><input ref={imageInputRef} type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" className="hidden" onChange={(event) => void addImage(event.target.files?.[0])} /><Button type="button" size="icon" variant="ghost" title="Add image" aria-label="Add image" className="h-8 w-8" disabled={isUploadingImage} onMouseDown={(event) => event.preventDefault()} onClick={() => imageInputRef.current?.click()}>{isUploadingImage ? <span className="text-xs">...</span> : <ImagePlus className="h-4 w-4" />}</Button></>}
        {actionButton("Clear formatting", <Eraser className="h-4 w-4" />, () => applyCommand("removeFormat"))}
        {actionButton("Undo", <Undo2 className="h-4 w-4" />, () => applyCommand("undo"))}
        {actionButton("Redo", <Redo2 className="h-4 w-4" />, () => applyCommand("redo"))}
      </div>

      {showHighlightEditor && (
        <div className="flex flex-wrap items-center gap-2 border-b bg-slate-50 p-2">
          <label className="flex items-center gap-2 text-sm">
            Highlight color
            <input
              type="color"
              className="h-8 w-10 cursor-pointer rounded border bg-white"
              value={highlightColor}
              onChange={(event) => setHighlightColor(event.target.value)}
            />
          </label>
          <Button type="button" size="sm" disabled={!highlightRange} onClick={applyHighlight}>Apply highlight</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setShowHighlightEditor(false)}>Cancel</Button>
          {!highlightRange && <p className="text-sm text-muted-foreground">Select text in the editor first.</p>}
        </div>
      )}

      {showLinkEditor && (
        <div className="flex flex-wrap items-center gap-2 border-b bg-slate-50 p-2">
          <Input className="h-8 min-w-64 flex-1 bg-white" type="url" value={linkUrl} aria-label="Link URL" onChange={(event) => setLinkUrl(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addLink() } }} />
          <Button type="button" size="sm" className="h-8" onClick={addLink}>Apply link</Button>
          <Button type="button" size="sm" variant="ghost" className="h-8" onClick={() => { setLinkUrl(""); setShowLinkEditor(false) }}>Cancel</Button>
        </div>
      )}

      <div
        ref={editorRef}
        contentEditable
        role="textbox"
        aria-label={ariaLabel}
        aria-required={ariaRequired}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        aria-multiline="true"
        suppressContentEditableWarning
        onInput={() => { emitChange(); updateActiveFormats() }}
        onKeyUp={updateActiveFormats}
        onMouseUp={updateActiveFormats}
        className={cn(
          "p-4 text-sm leading-6 outline-none [&_a]:text-blue-600 [&_a]:underline [&_blockquote]:my-3 [&_blockquote]:border-l-4 [&_blockquote]:pl-4 [&_blockquote]:italic [&_h1]:my-4 [&_h1]:text-4xl [&_h1]:font-bold [&_h2]:my-3 [&_h2]:text-3xl [&_h2]:font-bold [&_h3]:my-3 [&_h3]:text-2xl [&_h3]:font-semibold [&_h4]:my-2 [&_h4]:text-xl [&_h4]:font-semibold [&_h5]:my-2 [&_h5]:text-lg [&_h5]:font-semibold [&_h6]:my-2 [&_h6]:font-semibold [&_hr]:my-5 [&_img]:my-4 [&_img]:max-w-full [&_img]:rounded-lg [&_ol]:ml-6 [&_ol]:list-decimal [&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-slate-950 [&_pre]:p-4 [&_pre]:font-mono [&_pre]:text-slate-50 [&_ul]:ml-6 [&_ul]:list-disc [&_table]:my-4 [&_table]:w-full [&_table]:border-collapse [&_caption]:my-2 [&_caption]:text-sm [&_caption]:text-muted-foreground [&_th]:border [&_th]:border-slate-300 [&_th]:bg-slate-100 [&_th]:px-2 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-semibold [&_td]:border [&_td]:border-slate-300 [&_td]:px-2 [&_td]:py-1.5 [&_td]:align-top [&_td]:text-slate-950",
          editorClassName
        )}
      />
      {maxLength && <p className="border-t bg-slate-50 px-4 py-2 text-right text-xs text-muted-foreground">{characterCount}/{maxLength} saved characters</p>}
    </div>
  )
}
