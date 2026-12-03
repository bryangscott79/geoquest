"use client";
import { LogOut, User } from "lucide-react";
import { Avatar, DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from "@gw/ui";
import { signOutAction } from "@/app/auth-actions";

const ROLE: Record<string, string> = { admin: "Admin", sales: "Sales", engineering: "Engineering", leadership: "Leadership", plant_viewer: "Plant viewer" };

export function UserMenu({ name, role, email }: { name: string; role: string; email: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="ml-1 flex items-center gap-2 rounded-md px-1.5 py-1 hover:bg-surface-sunk" aria-label="Account menu" data-testid="user-menu">
          <Avatar name={name} size={28} />
          <span className="hidden text-left text-sm leading-tight md:block">
            <span className="block font-medium">{name}</span>
            <span className="block text-xs text-muted">{ROLE[role] ?? role}</span>
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>{email}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled>
          <User /> {ROLE[role] ?? role}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => signOutAction()}>
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
