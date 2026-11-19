import type { Metadata } from "next";
import Link from "next/link";
import { siteConfig, supportMailto } from "@/config/site";

export const metadata: Metadata = {
  title: "Terms of Use",
  description: "Terms for the JOTA iPhone app, including photo estimates, accounts, and App Store subscriptions.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <article className="wrap legal">
      <p className="eyebrow">Terms</p>
      <h1>Terms of use</h1>
      <p className="lede">Effective {siteConfig.privacyEffectiveDate}. These terms cover the JOTA iPhone app and this website.</p>
      <div className="prose">
        <h2>1. Agreement</h2>
        <p>
          If you install or use JOTA, these terms apply. If you do not agree, do not use the app. The{" "}
          <Link href="/privacy">Privacy Policy</Link> explains what information the app handles.
        </p>

        <h2>2. Who operates JOTA</h2>
        <p>
          JOTA is operated by the people who publish the app. Questions about these terms go to{" "}
          <a href={supportMailto("JOTA terms")}>{siteConfig.supportEmail}</a>.
        </p>

        <h2>3. Eligibility</h2>
        <p>
          JOTA is not directed to children under 13. You need an Apple ID to use Sign in with Apple or to buy a
          subscription. You are responsible for the device you use and for the meals you log.
        </p>

        <h2>4. The account</h2>
        <p>
          Installing JOTA creates an anonymous account. You do not pick a password. You can link Sign in with Apple,
          which attaches that Apple identity to the same account. You are responsible for the phone you use and for
          reviewing what you log. There is no separate web login on this website.
        </p>

        <h2>5. The service</h2>
        <p>
          JOTA helps you track protein. You can photograph a meal for an estimate, add a protein amount yourself, search
          foods, scan a barcode, and follow a daily protein range. Reminders, a Home Screen widget, and a Lock Screen
          Live Activity are part of the iOS app. Features can change.
        </p>

        <h2>6. Photo estimates</h2>
        <p>
          If you submit a meal photo, JOTA sends it for an AI estimate of the protein in what is visible. The result is
          an estimate. It can be wrong because of portion size, ingredients the camera cannot see, or the photo itself.
          You are shown the estimate and can edit it before it is saved. JOTA does not guarantee that an estimate is
          accurate, complete, or suitable for a medical diet.
        </p>

        <h2>7. Not medical or nutrition advice</h2>
        <p>
          Protein totals, ranges, and estimates are information for your own tracking. They are not medical advice,
          dietary advice, or a diagnosis. They are not a substitute for a physician or a registered dietitian. You are
          responsible for decisions you make about what you eat.
        </p>

        <h2>8. Subscriptions</h2>
        <p>
          JOTA may offer an auto-renewing subscription through the Apple App Store, including monthly and annual plans.
          If a purchase screen is shown, Apple shows the price, the billing period, and any free trial before you
          confirm. Apple charges the payment method on your Apple ID when a trial ends, unless you cancel first.
          Payment, receipts, and failed charges are handled by Apple. This website does not start a subscription.
        </p>

        <h2>9. Free trial</h2>
        <p>
          If a plan includes a free introductory offer, Apple decides whether your Apple ID is eligible, including
          whether you have already used a trial. The length and price are the ones Apple shows at purchase.
        </p>

        <h2>10. Cancellation and refunds</h2>
        <p>
          Manage or cancel an App Store subscription in your Apple ID subscription settings:{" "}
          <a href={siteConfig.subscription.manageUrl}>apps.apple.com/account/subscriptions</a>. Deleting a JOTA account,
          or deleting the app, does not cancel the Apple subscription.           Refunds for App Store charges are requested from Apple.
        </p>

        <h2>11. Your photos and other content</h2>
        <p>
          You keep ownership of the photos and notes you submit. You give JOTA permission to store them, show them back
          to you, and send a photo and optional note to the estimation provider described in the{" "}
          <Link href="/privacy">Privacy Policy</Link>, so the app can do what you asked. That permission lasts until the
          content is deleted under that policy.
        </p>

        <h2>12. JOTA’s intellectual property</h2>
        <p>
          The JOTA name, the app, the widget, and this website’s design and copy belong to JOTA. These terms do not
          transfer that ownership. They let you use the app for your own tracking.
        </p>

        <h2>13. Acceptable use</h2>
        <p>Do not misuse JOTA. That includes trying to break or overload the service, probing it without permission, uploading unlawful content, or using the estimate as if it were a certified lab result.</p>

        <h2>14. Availability</h2>
        <p>
          JOTA can change, suspend, or stop features. Photo estimates depend on the phone, the network, and the
          estimation provider. A failed estimate is a reason to add the protein yourself, not a promise that every photo
          will resolve.
        </p>

        <h2>15. Disclaimers and liability</h2>
        <p>
          The service and its estimates are provided as available. To the extent the law allows, JOTA disclaims
          warranties of accuracy, fitness for a particular diet, and uninterrupted operation. To the extent the law
          allows, JOTA is not liable for indirect or consequential damages, or for decisions you make about what you
          eat based on an estimate. Nothing in these terms limits liability that cannot legally be limited.
        </p>

        <h2>16. Ending an account</h2>
        <p>
          You can stop using JOTA by deleting the app. That does not by itself erase the synced account. Account
          deletion is described on the <Link href="/delete-account">delete account</Link> page. We may refuse or close
          access if the service is misused.
        </p>

        <h2>17. Law and disputes</h2>
        <p>
          The laws that apply to you still apply. These terms do not choose a court, and they do not require
          arbitration. If a dispute cannot be resolved by emailing us, you may bring it in the courts that the law
          already gives you, including small claims where that is available.
        </p>

        <h2>18. Changes to these terms</h2>
        <p>
          If we change these terms, we will post the new version on this page and update the effective date. If you
          keep using JOTA after that date, the updated terms apply.
        </p>

        <h2>19. Contact</h2>
        <p>
          <a href={supportMailto("JOTA terms")}>{siteConfig.supportEmail}</a>
        </p>
      </div>
    </article>
  );
}
