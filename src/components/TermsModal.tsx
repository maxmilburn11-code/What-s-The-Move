"use client";
import { Modal } from "./ui";

export function TermsModal({ open, onClose, onAgree }: { open: boolean; onClose: () => void; onAgree?: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="User Terms & Community Guidelines">
      <div className="space-y-4 text-sm leading-relaxed text-slate-300">
        <p className="text-xs text-slate-500">Last updated for the Athens, OH launch. Class project: not legal advice.</p>
        <div>
          <h3 className="mb-1 font-semibold text-white">1. Who can use What&apos;s the Move?</h3>
          <p>You must be at least 18 to create an account. You are responsible for following local laws, including the legal drinking age of 21. Never drink and drive.</p>
        </div>
        <div>
          <h3 className="mb-1 font-semibold text-white">2. Honest reports only</h3>
          <p>Wait times, &quot;Still Accurate?&quot; votes and Vibe Checks must reflect what you are actually seeing right now. Fake, spam or coordinated reports to boost or hurt a bar are not allowed and may get your account removed.</p>
        </div>
        <div>
          <h3 className="mb-1 font-semibold text-white">3. Respect people in your photos</h3>
          <p>Show the vibe, not individuals. Don&apos;t post photos that single out, embarrass or identify people without consent. No nudity, violence, illegal activity, harassment or hate speech.</p>
        </div>
        <div>
          <h3 className="mb-1 font-semibold text-white">4. Moderation</h3>
          <p>Anyone can report a post. Posts with several reports are hidden automatically and reviewed by admins, who may delete content or suspend accounts.</p>
        </div>
        <div>
          <h3 className="mb-1 font-semibold text-white">5. Venue accounts</h3>
          <p>Venue / bouncer accounts may only update information for the bar they are assigned to and must post accurate wait, capacity and cover info.</p>
        </div>
        <div>
          <h3 className="mb-1 font-semibold text-white">6. Your data</h3>
          <p>We store your name, email, phone and preferences to run your account. Posts you make (photo, tags, caption, first name) are public. Deals, hours and wait times are informational and may change without notice.</p>
        </div>
      </div>
      {onAgree && (
        <button
          className="btn-primary mt-5 w-full"
          onClick={() => {
            onAgree();
            onClose();
          }}
        >
          I agree
        </button>
      )}
    </Modal>
  );
}
