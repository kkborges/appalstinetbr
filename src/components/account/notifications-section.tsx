// src/components/account/notifications-section.tsx
"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { NotificationPrefsForm } from "@/components/notifications";

/** Aba "Avisos": as mesmas preferências da engrenagem do sino, agora também em Minha conta. */
export function NotificationsSection() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Avisos</CardTitle>
        <CardDescription>Escolha o que você quer receber. As mudanças são salvas na hora.</CardDescription>
      </CardHeader>
      <CardContent>
        <NotificationPrefsForm />
      </CardContent>
    </Card>
  );
}
