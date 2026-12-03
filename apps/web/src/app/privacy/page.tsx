import type { Metadata } from "next";
import Link from "next/link";
import { siteConfig, supportMailto } from "@/config/site";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How JOTA collects, uses, and shares information when you track protein in the iPhone app, and how to ask for your account to be deleted.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <article className="wrap legal">
      <p className="eyebrow">Privacy</p>
      <h1>Privacy policy</h1>
      <p className="lede">Effective {siteConfig.privacyEffectiveDate}. This policy covers the JOTA iPhone app and this website.</p>
      <div className="prose">
        <h2>Who we are</h2>
        <p>
          JOTA is a protein tracking app for iPhone. In this policy, “JOTA,” “we,” and “us” mean the operator of
          that app and of this website. Privacy questions go to{" "}
          <a href={supportMailto("JOTA privacy")}>{siteConfig.supportEmail}</a>.
        </p>

        <h2>Information we collect</h2>
        <p>What we hold depends on how you use JOTA.</p>
        <ul>
          <li>
            <strong>Account.</strong> Installing the app creates an account. You do not choose a password. If you use
            Sign in with Apple, we receive the Apple identity for that sign-in and the name Apple shares if you allow
            it. Apple’s own policy covers what Apple collects during sign-in.
          </li>
          <li>
            <strong>Profile.</strong> Display name, body weight and unit, the protein range you are aiming for, the goal
            you picked (build muscle, lose fat, maintain, or eat more protein), time zone, and whether you finished
            setting up the app.
          </li>
          <li>
            <strong>Food log.</strong> Food name, optional brand, serving, protein, and any calories, carbohydrate, fat,
            or note you enter. Also the meal, the date, and how you added it: search, barcode, a saved or recent food,
            a custom food, quick add, a photo estimate, or a copy of an earlier meal.
          </li>
          <li>
            <strong>Photos.</strong> Meal photos you submit, an optional note about the photo, and the estimate that
            comes back. Photos are stored privately for your account and are not publicly accessible.
          </li>
          <li>
            <strong>Preferences and saved items.</strong> Favorites, custom foods, saved meals, a manual daily total if
            you set one, and the reminder settings used to schedule notifications on your phone.
          </li>
          <li>
            <strong>Feedback.</strong> If you write to us from the app, we store the message, an optional display name,
            and an identifier for your account.
          </li>
          <li>
            <strong>Subscription status.</strong> If you buy a subscription, Apple processes the payment. We do not
            receive your card number. We may receive whether access is active, which product you bought, the store,
            when it expires, and whether it will renew.
          </li>
          <li>
            <strong>Usage.</strong> If analytics are enabled in the app, we record events such as opening a screen,
            logging a meal, or changing a goal. An event can include your account identifier, display name, time zone,
            and the protein amount on a log. It does not include meal photos, food names, or notes you typed about a
            meal. If analytics are not enabled, those events are not sent.
          </li>
        </ul>
        <p>A copy of your log stays on the phone and syncs to our database when the phone is online.</p>

        <h2>How we use it</h2>
        <ul>
          <li>To keep your account, profile, and food log, and to sync them.</li>
          <li>To estimate protein from a photo and let you correct that estimate before it is saved.</li>
          <li>To show your day against your protein range, and to schedule reminders on your phone.</li>
          <li>To provide search and barcode results.</li>
          <li>To know whether an App Store subscription is active.</li>
          <li>To read feedback you choose to send, and to understand which parts of the app people use.</li>
        </ul>
        <p>We do not sell your personal information, and we do not use it for advertising.</p>

        <h2>Meal photos</h2>
        <p>
          When you submit a photo, the app uploads it so we can show it back to you and so it can be estimated. The
          estimate is not saved as a log until you review it. You can edit the foods or the total, replace it with your
          own number, or discard it.
        </p>
        <p>
          To make the estimate, our API confirms the photo belongs to your account, creates a link that lasts about
          five minutes, and sends that link to OpenAI with any short note you added. OpenAI returns the foods it thinks
          it sees, a protein amount for each, a total, and a confidence rating. We store that estimate with the
          analysis. The result is approximate. It is not a lab test and it is not medical or dietary advice.
        </p>
        <p>
          We send the photo to OpenAI only to produce your estimate. We do not use your photos to train a JOTA model.
          OpenAI processes the request under its own terms. We do not control how long OpenAI keeps an API request on
          its side. OpenAI describes that in its{" "}
          <a href="https://openai.com/policies/api-data-usage-policies">API data usage policies</a>.
        </p>

        <h2>Who else receives information</h2>
        <p>We share information with service providers only so the app can run:</p>
        <ul>
          <li>Supabase, for the account, the database, and private photo storage.</li>
          <li>Vercel, for the API that searches foods, estimates photos, and receives subscription updates.</li>
          <li>OpenAI, for photo estimates, as described above.</li>
          <li>USDA FoodData Central, which receives the text you search for.</li>
          <li>Open Food Facts, which receives a barcode you scan.</li>
          <li>Apple, for Sign in with Apple, App Store payments, reminders, widgets, and Live Activities.</li>
          <li>RevenueCat, if you subscribe, to tell us whether that subscription is active.</li>
          <li>PostHog, for the usage events described above, if analytics are enabled.</li>
        </ul>
        <p>
          These providers may process information in the United States and in other countries where they operate.
        </p>

        <h2>How long we keep it</h2>
        <p>
          We keep your profile, logs, photos, and estimates so the app can show them to you. They stay until you delete
          them or until we delete your account. Removing a meal in the app takes it off your log. If you ask us to
          delete your account, we delete the account and the information tied to it, including meal photos stored for
          that account.
        </p>
        <p>
          Feedback you sent may be kept after the account is gone, without your name or account identifier. Apple keeps its own
          records of App Store purchases. We may keep a record of a deletion request itself, so we can show that we
          handled it.
        </p>

        <h2>Your choices</h2>
        <p>
          You can edit or remove food logs in the app. You can change your name, weight, goal, and protein range in
          Profile. You can turn reminders off in the app and in iOS Settings. You can skip Sign in with Apple. You can
          log protein without taking a photo.
        </p>
        <p>
          To ask for a copy of your information, a correction, or deletion of the account, email{" "}
          <a href={supportMailto("JOTA privacy request")}>{siteConfig.supportEmail}</a>. The steps for deletion are on
          the <Link href="/delete-account">delete account</Link> page. Deleting the app from your phone does not delete
          the account. Canceling an Apple subscription does not delete it either. Manage a subscription at{" "}
          <a href={siteConfig.subscription.manageUrl}>apps.apple.com/account/subscriptions</a>.
        </p>
        <p>
          Depending on where you live, you may have additional rights to access, correct, or delete personal
          information, or to appeal a decision. Email us and we will honor the rights that apply to you. We will not
          discriminate against you for making a request.
        </p>

        <h2>Children</h2>
        <p>
          JOTA is not directed to children under 13, and we do not knowingly collect personal information from children
          under 13. If you believe a child has given us information, email{" "}
          <a href={supportMailto("JOTA privacy")}>{siteConfig.supportEmail}</a> and we will delete it.
        </p>

        <h2>Security</h2>
        <p>
          The app connects to our service over HTTPS. Records in the database are limited so one account cannot read
          another account’s information. Meal photos are stored privately, and the link used for an estimate expires
          after a few minutes. No method of storage or transmission is perfectly secure.
        </p>

        <h2>Changes</h2>
        <p>
          If we change this policy, we will post the new version on this page and update the effective date. If you
          keep using JOTA after the new date, the updated policy applies to that use.
        </p>

        <h2>Contact</h2>
        <p>
          Email <a href={supportMailto("JOTA privacy")}>{siteConfig.supportEmail}</a> for privacy questions, access
          requests, and deletion requests.
        </p>
      </div>
    </article>
  );
}
