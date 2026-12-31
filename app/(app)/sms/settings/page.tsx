"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { useToast } from "@/components/ui/use-toast"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { AlertCircle, ArrowLeft, Loader2, RefreshCw, Save } from "lucide-react"
import { apiFetch } from "@/lib/api-client"
import { BRAND_SMS_SENDER_ID } from "@/lib/brand"

export default function SmsSettingsPage() {
  const [isLoading, setIsLoading] = useState(true)
  const [isLoadingBalance, setIsLoadingBalance] = useState(false)
  const [balance, setBalance] = useState<{ amount?: number; currency?: string; lastUpdated?: string } | null>(null)
  const [balanceError, setBalanceError] = useState<string | null>(null)
  const [settings, setSettings] = useState({
    notifyLkUserId: "",
    notifyLkApiKey: "",
    notifyLkSenderId: BRAND_SMS_SENDER_ID,
    isActive: true
  })
  const [isSaving, setIsSaving] = useState(false)
  const [hasChanges, setHasChanges] = useState(false)
  type SmsSettings = {
    notifyLkUserId?: string;
    notifyLkApiKey?: string;
    notifyLkSenderId?: string;
    isActive?: boolean;
  };

  const fetchBalance = async () => {
    if (!settings.notifyLkUserId || !settings.notifyLkApiKey) {
      setBalanceError("Please save your Notify.lk credentials first")
      return
    }

    try {
      setIsLoadingBalance(true)
      setBalanceError(null)
      const response = await apiFetch("/api/sms/balance")
      const data = await response.json()
      
      if (response.ok) {
        setBalance({
          amount: data.balance,
          currency: data.currency,
          lastUpdated: data.lastUpdated
        })
      } else {
        throw new Error(data.error || "Failed to fetch balance")
      }
    } catch (error) {
      console.error("Error fetching balance:", error)
      setBalanceError(error instanceof Error ? error.message : "Failed to fetch balance")
      setBalance(null)
    } finally {
      setIsLoadingBalance(false)
    }
  }

  const [originalSettings, setOriginalSettings] = useState<SmsSettings | null>(null)
  const { toast } = useToast()

  useEffect(() => {
    fetchSettings()
  }, [])

  // Fetch balance when settings are loaded or changed
  useEffect(() => {
    if (settings.notifyLkUserId && settings.notifyLkApiKey) {
      fetchBalance()
    }
  }, [settings.notifyLkUserId, settings.notifyLkApiKey])

  type SmsSettingsResponse = {
    notifyLkUserId?: string;
    notifyLkApiKey?: string;
    notifyLkSenderId?: string;
    isActive?: boolean;
  };

  const fetchSettings = async () => {
    try {
      setIsLoading(true);
      const response = await apiFetch("/api/sms/settings");
      const data = await response.json();
      
      if (data.data) {
        const settingsData = data.data;
        console.log("Fetched settings:", settingsData); // Debug log
        
        setSettings({
          notifyLkUserId: settingsData.notifyLkUserId || "",
          notifyLkApiKey: settingsData.notifyLkApiKey || "",
          notifyLkSenderId: settingsData.notifyLkSenderId || BRAND_SMS_SENDER_ID,
          isActive: settingsData.isActive !== false
        });
        
        setOriginalSettings({
          notifyLkUserId: settingsData.notifyLkUserId || "",
          notifyLkApiKey: settingsData.notifyLkApiKey || "",
          notifyLkSenderId: settingsData.notifyLkSenderId || BRAND_SMS_SENDER_ID,
          isActive: settingsData.isActive !== false
        });
      }
    } catch (error) {
      console.error("Error fetching SMS settings:", error)
      toast({
        title: "Error",
        description: "Failed to load SMS settings",
        variant: "destructive"
      })
    } finally {
      setIsLoading(false)
    }
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value, type, checked } = e.target;
    
    // If this is the API key field and it's the masked value, don't update it
    if (name === 'notifyLkApiKey' && value === '••••••••••') {
      return;
    }
    
    setSettings(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
    
    setHasChanges(true);
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    // If API key is masked with dots, don't send it (it hasn't changed)
    const apiKeyToSend = settings.notifyLkApiKey === "••••••••••" 
      ? undefined 
      : settings.notifyLkApiKey
    
    if (!settings.notifyLkUserId || (!apiKeyToSend && !originalSettings?.notifyLkApiKey)) {
      toast({
        title: "Validation Error",
        description: "User ID and API Key are required",
        variant: "destructive"
      })
      return
    }

    try {
      setIsSaving(true)
      const response = await apiFetch("/api/sms/settings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          notifyLkUserId: settings.notifyLkUserId.trim(),
          ...(apiKeyToSend && { notifyLkApiKey: apiKeyToSend.trim() }),
          notifyLkSenderId: settings.notifyLkSenderId.trim()
        })
      })

      if (!response.ok) {
        throw new Error("Failed to save settings")
      }

      const data = await response.json()
      
      toast({
        title: "Success",
        description: "SMS settings saved successfully"
      })
      
      setOriginalSettings(prev => ({
        ...prev,
        notifyLkSenderId: data.data.notifyLkSenderId || BRAND_SMS_SENDER_ID,
        isActive: settings.isActive,
        ...(apiKeyToSend && { notifyLkApiKey: "••••••••••" }),
        notifyLkUserId: settings.notifyLkUserId
      }))
      setHasChanges(false)
    } catch (error) {
      console.error("Error saving SMS settings:", error)
      toast({
        title: "Error",
        description: "Failed to save SMS settings",
        variant: "destructive"
      })
    } finally {
      setIsSaving(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="flex flex-col items-center gap-2">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-muted-foreground">Loading SMS settings...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">SMS Settings</h1>
          <p className="text-muted-foreground">Configure your SMS service provider settings</p>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Switch
              id="isActive"
              checked={settings.isActive}
              onCheckedChange={(checked) =>
                handleInputChange({
                  target: { name: "isActive", checked },
                } as React.ChangeEvent<HTMLInputElement>)
              }
            />
            <Label htmlFor="isActive">Enable SMS Service</Label>
          </div>

          <div className="text-right">
            {balance ? (
              <div className="flex items-center space-x-2">
                <span className="text-sm text-muted-foreground">
  Available SMS count: <span className="font-bold text-foreground">{balance.amount}</span>
</span>

                <Button 
                  variant="ghost" 
                  size="sm" 
                  onClick={fetchBalance}
                  disabled={isLoadingBalance}
                >
                  {isLoadingBalance ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="h-4 w-4" />
                  )}
                </Button>
              </div>
            ) : balanceError ? (
              <div className="text-sm text-destructive">
                {balanceError}
                <Button 
                  variant="ghost" 
                  size="sm" 
                  onClick={fetchBalance}
                  disabled={isLoadingBalance}
                  className="ml-2"
                >
                  {isLoadingBalance ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="h-4 w-4" />
                  )}
                </Button>
              </div>
            ) : (
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={fetchBalance}
                disabled={isLoadingBalance}
              >
                {isLoadingBalance ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <RefreshCw className="h-4 w-4 mr-1" />
                    Check Balance
                  </>
                )}
              </Button>
            )}
          </div>
        </div>

        {!settings.isActive && (
          <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4">
            <div className="flex">
              <div className="flex-shrink-0">
                <AlertCircle className="h-5 w-5 text-yellow-400" aria-hidden="true" />
              </div>
              <div className="ml-3">
                <p className="text-sm text-yellow-700">
                  SMS service is currently disabled. You need to enable it to send SMS messages.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Notify.lk API Settings</CardTitle>
          <CardDescription>
            Enter your Notify.lk API credentials to enable SMS functionality
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="notifyLkUserId">User ID</Label>
                <Input
                  id="notifyLkUserId"
                  name="notifyLkUserId"
                  type="text"
                  value={settings.notifyLkUserId}
                  onChange={handleInputChange}
                  required
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="notifyLkApiKey">API Key</Label>
                <div className="relative">
                  <Input
                    id="notifyLkApiKey"
                    name="notifyLkApiKey"
                    type="password"
                    value={
                      settings.notifyLkApiKey === originalSettings?.notifyLkApiKey && originalSettings?.notifyLkApiKey
                        ? "••••••••••"
                        : settings.notifyLkApiKey
                    }
                    onChange={handleInputChange}
                    required={!originalSettings?.notifyLkApiKey}
                    className={originalSettings?.notifyLkApiKey && settings.notifyLkApiKey === originalSettings.notifyLkApiKey ? "text-muted-foreground" : ""}
                  />
                  {originalSettings?.notifyLkApiKey && (
                    <p className="text-xs text-muted-foreground mt-1">
                      {settings.notifyLkApiKey === originalSettings.notifyLkApiKey 
                        ? "Leave as is to keep the existing API key"
                        : "Enter a new API key to update it"}
                    </p>
                  )}
                </div>
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="notifyLkSenderId">Sender ID (Optional)</Label>
                <Input
                  id="notifyLkSenderId"
                  name="notifyLkSenderId"
                  type="text"
                  value={settings.notifyLkSenderId}
                  onChange={handleInputChange}
                  maxLength={11}
                />
                <p className="text-xs text-muted-foreground">
                  Max 11 characters. Defaults to {BRAND_SMS_SENDER_ID}; leave empty to use your provider's default.
                </p>
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={!hasChanges || isSaving}>
                {isSaving ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="mr-2 h-4 w-4" />
                    Save Changes
                  </>
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
