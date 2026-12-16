"use client";

import { Bell, Loader2, User } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth, useSession } from "@/hooks/use-auth";
import { HeaderSearch } from "@/components/header-search";
import { useNotificationCenter } from "@/components/notification-listener";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { formatDisplayDateTime } from "@/lib/date";

interface HeaderProps {
  defaultExpanded?: boolean;
  onToggle?: (isExpanded: boolean) => void;
  className?: string;
}

const formatNotificationTime = (value: string) => {
  return formatDisplayDateTime(value, "");
};

export function Header({ className = "" }: HeaderProps) {
  const router = useRouter();
  const { data: session } = useSession();
  const { logout } = useAuth();
  const {
    items,
    unreadCount,
    loading,
    loadUnreadNotifications,
    refreshUnreadCount,
    markAsRead,
    markAllAsRead,
  } = useNotificationCenter();
  const userName = session?.user?.name || "Demo Admin";
  const userAvatar = session?.user?.avatar || "";

  return (
    <header className={`h-16 border-b border-border bg-white ${className}`}>
      <div className="flex h-full items-center justify-between gap-4 px-4 md:px-6">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <SidebarTrigger className="h-9 w-9 rounded-md text-foreground hover:bg-muted" />
          <div className="hidden w-full max-w-sm sm:block">
            <HeaderSearch />
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <DropdownMenu
            onOpenChange={(open) => {
              if (!open) return;
              void loadUnreadNotifications();
              void refreshUnreadCount();
            }}
          >
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label={
                  unreadCount
                    ? `Notifications, ${unreadCount} unread`
                    : "Notifications"
                }
                className="relative"
              >
                <Bell className="h-4 w-4" />
                {unreadCount ? (
                  <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold leading-none text-white ring-2 ring-white">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                ) : null}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-[min(22rem,calc(100vw-2rem))] p-0">
              <DropdownMenuLabel className="flex items-center justify-between px-4 py-3">
                <span>
                  <span className="block text-sm font-semibold">Notifications</span>
                  <span className="block text-xs font-normal text-muted-foreground">
                    Recent push notifications
                  </span>
                </span>
                {unreadCount ? (
                  <button
                    type="button"
                    className="text-xs font-medium text-primary hover:underline"
                    onClick={(event) => {
                      event.preventDefault();
                      void markAllAsRead();
                    }}
                  >
                    Mark all as read
                  </button>
                ) : null}
              </DropdownMenuLabel>
              <DropdownMenuSeparator className="m-0" />
              <div className="max-h-80 overflow-y-auto p-1.5">
                {loading ? (
                  <div className="flex items-center justify-center gap-2 px-4 py-8 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Loading notifications...
                  </div>
                ) : items.length ? (
                  items.map((notification) => (
                    <DropdownMenuItem
                      key={notification.id}
                      className="h-auto items-start gap-3 px-3 py-3"
                      onSelect={(event) => {
                        event.preventDefault();
                        void markAsRead(notification.id).then(() => {
                          if (notification.url) router.push(notification.url);
                        });
                      }}
                    >
                      <span className="relative mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700">
                        <Bell className="h-4 w-4" />
                        <span className="absolute right-0 top-0 h-2 w-2 rounded-full bg-red-500 ring-2 ring-white" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">
                          {notification.title}
                        </span>
                        {notification.body ? (
                          <span className="mt-0.5 block line-clamp-2 text-xs leading-5 text-muted-foreground">
                            {notification.body}
                          </span>
                        ) : null}
                        <span className="mt-1 block text-[11px] text-muted-foreground">
                          {formatNotificationTime(notification.receivedAt)}
                        </span>
                      </span>
                    </DropdownMenuItem>
                  ))
                ) : (
                  <div className="px-4 py-8 text-center">
                    <Bell className="mx-auto h-6 w-6 text-muted-foreground/60" />
                    <p className="mt-2 text-sm font-medium">No unread notifications</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      You are all caught up.
                    </p>
                  </div>
                )}
              </div>
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                className="h-10 gap-2 rounded-md border-border bg-white px-3 font-medium"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-muted text-xs font-semibold text-muted-foreground">
                  {userAvatar ? (
                    <img
                      src={userAvatar}
                      alt={`${userName} profile picture`}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    userName.charAt(0).toUpperCase()
                  )}
                </span>
                <span className="hidden max-w-32 truncate text-sm md:inline">
                  {userName}
                </span>
                <User className="h-4 w-4 text-muted-foreground md:hidden" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>Account</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/account">My Account</Link>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={logout}
                className="text-red-600 focus:text-red-600"
              >
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
