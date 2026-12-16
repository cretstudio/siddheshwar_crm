"use client"

import { useEffect, useRef, useState } from "react"
import { Camera, Check, Loader2, RefreshCw, Square } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

export type CameraCaptureMode = "photo" | "video"

type CameraCaptureDialogProps = {
  open: boolean
  mode: CameraCaptureMode
  onOpenChange: (open: boolean) => void
  onCapture: (file: File) => void
}

const PHOTO_MAX_DIMENSION = 1920
const PHOTO_WEBP_QUALITY = 0.6
const SUPPORTED_VIDEO_MIME_TYPES = [
  'video/mp4;codecs="avc1.42E01E,mp4a.40.2"',
  'video/mp4',
]

const getSupportedVideoMimeType = () => {
  if (typeof MediaRecorder === "undefined") return null
  return SUPPORTED_VIDEO_MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type)) || null
}

export function CameraCaptureDialog({ open, mode, onOpenChange, onCapture }: CameraCaptureDialogProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment")
  const [starting, setStarting] = useState(false)
  const [recording, setRecording] = useState(false)
  const [error, setError] = useState("")
  const [capturedFile, setCapturedFile] = useState<File | null>(null)
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null)

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
  }

  const stopRecorder = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") recorderRef.current.stop()
  }

  const clearCaptured = () => {
    if (capturedUrl) URL.revokeObjectURL(capturedUrl)
    setCapturedFile(null)
    setCapturedUrl(null)
  }

  const startCamera = async (facing: "environment" | "user") => {
    clearCaptured()
    setError("")
    setRecording(false)
    stopStream()
    setStarting(true)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: facing, aspectRatio: { ideal: 4 / 3 } },
        audio: false,
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play().catch(() => {})
      }
    } catch {
      setError("Camera permission was denied or the camera could not be opened. Allow camera access and retry, or upload media from the gallery instead.")
    } finally {
      setStarting(false)
    }
  }

  useEffect(() => {
    if (!open) {
      stopRecorder()
      stopStream()
      if (capturedUrl) URL.revokeObjectURL(capturedUrl)
      setCapturedFile(null)
      setCapturedUrl(null)
      setRecording(false)
      setError("")
      return
    }
    void startCamera(facingMode)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    return () => {
      stopRecorder()
      stopStream()
      if (capturedUrl) URL.revokeObjectURL(capturedUrl)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const capturePhoto = () => {
    const video = videoRef.current
    if (!video || !video.videoWidth || !video.videoHeight) return
    const canvas = document.createElement("canvas")
    const scale = Math.min(1, PHOTO_MAX_DIMENSION / Math.max(video.videoWidth, video.videoHeight))
    canvas.width = Math.round(video.videoWidth * scale)
    canvas.height = Math.round(video.videoHeight * scale)
    const context = canvas.getContext("2d")
    if (!context) return
    context.drawImage(video, 0, 0, canvas.width, canvas.height)
    canvas.toBlob((blob) => {
      if (!blob) {
        setError("Could not process the captured photo. Try again.")
        return
      }
      const file = new File([blob], `camera-${Date.now()}.webp`, { type: "image/webp" })
      setCapturedFile(file)
      setCapturedUrl(URL.createObjectURL(file))
    }, "image/webp", PHOTO_WEBP_QUALITY)
  }

  const startRecording = () => {
    const stream = streamRef.current
    if (!stream) return
    const mimeType = getSupportedVideoMimeType()
    if (!mimeType) {
      setError("Video recording in MP4 is not supported in this browser. Upload the video from the gallery instead.")
      return
    }
    const isMp4 = mimeType.startsWith("video/mp4")
    const chunks: BlobPart[] = []
    const recorder = new MediaRecorder(stream, { mimeType })
    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) chunks.push(event.data)
    }
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: "video/mp4" })
      const file = new File([blob], `camera-${Date.now()}.mp4`, { type: "video/mp4" })
      recorderRef.current = null
      if (!isMp4) {
        setError("Your device could not record in MP4 format. Upload the video from the gallery instead.")
        return
      }
      setRecording(false)
      setCapturedFile(file)
      setCapturedUrl(URL.createObjectURL(blob))
      stopStream()
    }
    recorderRef.current = recorder
    recorder.start()
    setRecording(true)
  }

  const retake = () => {
    stopRecorder()
    void startCamera(facingMode)
  }

  const useCaptured = () => {
    if (!capturedFile) return
    onCapture(capturedFile)
  }

  const flipCamera = () => {
    const next = facingMode === "environment" ? "user" : "environment"
    setFacingMode(next)
    void startCamera(next)
  }

  return (
    <Dialog open={open} onOpenChange={(next) => {
      if (!next) {
        stopRecorder()
        stopStream()
        if (capturedUrl) URL.revokeObjectURL(capturedUrl)
        setCapturedFile(null)
        setCapturedUrl(null)
        setRecording(false)
        setError("")
      }
      onOpenChange(next)
    }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{mode === "photo" ? "Take photo" : "Record video"}</DialogTitle>
          <DialogDescription>
            {mode === "photo"
              ? "Point the camera and capture a photo. It will be converted to WebP, compressed, and uploaded."
              : "Record a short clip. It will be saved as MP4 and uploaded."}
          </DialogDescription>
        </DialogHeader>

        <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
          {!capturedUrl && (
            <video ref={videoRef} className={cn("h-full w-full object-cover", facingMode === "user" && "scale-x-[-1]")} muted playsInline autoPlay />
          )}
          {capturedUrl && mode === "photo" && <img src={capturedUrl} alt="Captured" className="h-full w-full object-cover" />}
          {capturedUrl && mode === "video" && <video src={capturedUrl} className="h-full w-full object-cover" controls playsInline />}
          {starting && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/70 text-white">
              <Loader2 className="h-6 w-6 animate-spin" />
              <span className="text-sm">Starting camera…</span>
            </div>
          )}
          {recording && (
            <span className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-red-600 px-2.5 py-1 text-xs font-semibold text-white">
              <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
              REC
            </span>
          )}
          {error && (
            <div className="absolute inset-x-0 bottom-0 bg-slate-950/85 p-3 text-sm text-white">{error}</div>
          )}
        </div>

        <DialogFooter className="flex-row items-center justify-between gap-2 sm:justify-between">
          <div className="flex items-center gap-2">
            {!capturedUrl && (
              <Button type="button" variant="outline" size="icon" onClick={flipCamera} disabled={starting || recording} title="Flip camera" aria-label="Flip camera">
                <RefreshCw className="h-4 w-4" />
              </Button>
            )}
            {capturedUrl ? (
              <>
                <Button type="button" variant="outline" onClick={retake} disabled={starting || recording}>
                  <RefreshCw className="mr-1.5 h-4 w-4" />
                  Retake
                </Button>
                <Button type="button" onClick={useCaptured}>
                  <Check className="mr-1.5 h-4 w-4" />
                  Use {mode === "photo" ? "photo" : "video"}
                </Button>
              </>
            ) : mode === "photo" ? (
              <Button type="button" onClick={capturePhoto} disabled={starting}>
                <Camera className="mr-1.5 h-4 w-4" />
                Capture
              </Button>
            ) : recording ? (
              <Button type="button" variant="destructive" onClick={stopRecorder}>
                <Square className="mr-1.5 h-4 w-4 fill-current" />
                Stop recording
              </Button>
            ) : (
              <Button type="button" onClick={startRecording} disabled={starting || recorderRef.current !== null}>
                <Camera className="mr-1.5 h-4 w-4" />
                Start recording
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}