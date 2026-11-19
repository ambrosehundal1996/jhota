import type { Metadata } from "next";
import Link from "next/link";
import { siteConfig, supportMailto } from "@/config/site";

export const metadata: Metadata = {
  title: "Delete your account",
  description: "How to ask JOTA to delete your account, what is erased, and how Apple subscriptions are handled.",
  alternates: { canonical: "/delete-account" },
};

export default function DeleteAccountPage() {
  return (
    <article className="wrap legal">
      <p className="eyebrow">Account</p>
      <h1>Delete your JOTA account.</h1>
      <p className="lede">
        Email us and we will delete your JOTA account and the information tied to it. This page does not delete an
        account by itself.
      </p>
      <div className="prose">
        <h2>Ask by email</h2>
        <p>
          Write to <a href={supportMailto("Delete my JOTA account")}>{siteConfig.supportEmail}</a> with the subject
          “Delete my JOTA account”. Tell us the display name on your profile if you set one, and whether you use Sign in
          with Apple. Use an email address you can read, so we can reply if we need to match the request to the right
          account.
        </p>
        <p>
          <a className="btn btn-primary" href={supportMailto("Delete my JOTA account")}>
            Email support
          </a>
        </p>

        <h2>What you can remove yourself</h2>
        <p>
          You can delete individual meals in the app. That removes them from your log. It does not close the account.
          Signing out is not deletion. Deleting the app from your phone leaves the account in place until we delete it.
        </p>

        <h2>What we delete</h2>
        <p>When we complete a deletion request, we delete:</p>
        <ul>
          <li>Your profile, including name, weight, goal, and protein range</li>
          <li>Food logs, custom foods, favorites, and saved meals</li>
          <li>Daily totals you set by hand</li>
          <li>Meal photos and the estimates made from them</li>
          <li>Notification preferences</li>
          <li>Subscription status stored for that account</li>
        </ul>
        <p>
          Feedback you sent may be kept with the account id removed, so the message is no longer tied to you. We may
          keep a short record that we received and completed the request.
        </p>

        <h2>Your subscription is separate</h2>
        <p>
          If you have an App Store subscription, cancel it in Apple’s subscription settings:{" "}
          <a href={siteConfig.subscription.manageUrl}>apps.apple.com/account/subscriptions</a>. Deleting the JOTA account
          does not cancel Apple billing, and canceling Apple billing does not delete the JOTA account.
        </p>

        <h2>Questions</h2>
        <p>
          Email <a href={supportMailto("JOTA account deletion")}>{siteConfig.supportEmail}</a>. The same address is on
          the <Link href="/support">support</Link> page. The <Link href="/privacy">privacy policy</Link> describes the
          data the app stores. We will reply to confirm when the account has been deleted.
        </p>
      </div>
    </article>
  );
}
