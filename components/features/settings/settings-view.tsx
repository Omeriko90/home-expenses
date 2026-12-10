"use client";

import { useI18n } from "@/lib/i18n/context";
import { Tabs } from "@/components/ui/tabs/Tabs";
import { ProfileForm } from "./profile-form";
import { PasswordForm } from "./password-form";
import { PeoplePanel, type Invitation, type Member } from "./people-panel";

export type SettingsUser = {
  id: string;
  name: string;
  email: string;
  locale: string;
  role: "ADMIN" | "MEMBER";
};

export function SettingsView({
  user,
  householdName,
  debitDay,
  members,
  invitations,
}: {
  user: SettingsUser;
  householdName: string;
  debitDay: number;
  members: Member[];
  invitations: Invitation[];
}) {
  const { t } = useI18n();

  return (
    <div className="flex flex-col gap-6">
      <Tabs
        defaultValue="profile"
        items={[
          {
            value: "profile",
            label: t.settings.profileTab,
            content: <ProfileForm user={user} />,
          },
          {
            value: "password",
            label: t.settings.passwordTab,
            content: <PasswordForm />,
          },
          {
            value: "people",
            label: t.settings.peopleTab,
            content: (
              <PeoplePanel
                currentUser={user}
                householdName={householdName}
                debitDay={debitDay}
                members={members}
                invitations={invitations}
              />
            ),
          },
        ]}
      />
    </div>
  );
}
