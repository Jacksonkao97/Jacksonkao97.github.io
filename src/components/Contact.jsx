import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
} from "react";
import { ArrowLeft, Check, ChevronDown, LoaderCircle } from "lucide-react";
import { contactReasons } from "@/constants/contact";
import { personalInfo } from "@/constants/resume";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import { Field, FieldGroup, FieldLabel } from "./ui/field";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";

// After Web3Forms has delivered the message, hand it to the Google Apps Script
// relay (apps-script/contact-relay/), which posts it to Discord and sends the
// visitor an auto-reply. Best effort: the visitor's message has already
// arrived, so nothing waits for this or reports its failure. text/plain and
// no-cors keep it a simple request, since Apps Script can't answer a CORS
// preflight.
function notifyRelay(submission) {
  const url = import.meta.env.VITE_CONTACT_RELAY_URL;
  if (!url) return;
  fetch(url, {
    method: "POST",
    mode: "no-cors",
    keepalive: true,
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(submission),
  }).catch(() => {});
}

async function sendMessage(prevState, formData) {
  const fields = {
    name: formData.get("name")?.trim(),
    email: formData.get("email")?.trim(),
    reason: formData.get("reason"),
    message: formData.get("message")?.trim(),
  };
  const { name, email, reason, message } = fields;

  // Honeypot: the "botcheck" box is hidden from people, so only bots that fill
  // in every field tick it. Pretend it worked so the bot moves on.
  if (formData.get("botcheck")) {
    return { success: true, fields };
  }

  if (!name || !email || !message) {
    return { success: false, fields, message: "Please fill out all fields." };
  }

  if (!contactReasons.includes(reason)) {
    return {
      success: false,
      fields,
      message: "Please choose what you're getting in touch about.",
    };
  }

  if (!/\S+@\S+\.\S+/.test(email)) {
    return {
      success: false,
      fields,
      message: "Please enter a valid email address.",
    };
  }

  try {
    const response = await fetch("https://api.web3forms.com/submit", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        access_key: import.meta.env.VITE_WEB3FORMS_KEY,
        subject: `Portfolio: ${reason} from ${name}`,
        from_name: "Portfolio contact form",
        name,
        email,
        reason,
        message,
      }),
    });
    const data = await response.json().catch(() => null);

    if (response.ok && data?.success) {
      notifyRelay({ name, email, reason, message });
      return { success: true, fields };
    }

    return {
      success: false,
      fields,
      message:
        response.status === 429
          ? "Too many messages in a short time. Please wait a minute and try again."
          : "Your message couldn't be sent. Please try again in a moment.",
    };
  } catch {
    return {
      success: false,
      fields,
      message:
        "Your message couldn't be sent. Check your connection and try again.",
    };
  }
}

function ContactForm({ onReset }) {
  const [state, formAction, isPending] = useActionState(sendMessage, null);
  const successRef = useRef(null);
  const sent = state?.success;

  // Move focus to the confirmation so keyboard and screen reader users land
  // on it instead of on a button that no longer exists.
  useEffect(() => {
    if (sent) successRef.current?.focus();
  }, [sent]);

  if (sent) {
    return (
      <div
        ref={successRef}
        tabIndex={-1}
        role="status"
        className="border-foreground flex-1 space-y-4 border p-6 outline-none md:p-8"
      >
        <div className="flex items-center gap-3">
          <span className="bg-foreground text-background flex size-7 items-center justify-center">
            <Check className="size-4" aria-hidden="true" />
          </span>
          <p className="font-display text-foreground text-lg md:text-xl">
            Message sent
          </p>
        </div>
        <p className="text-muted-foreground text-sm md:text-base">
          Thanks{state.fields?.name ? `, ${state.fields.name}` : ""}. I read
          every message and will reply to{" "}
          <span className="text-foreground">
            {state.fields?.email || "your email"}
          </span>{" "}
          as soon as I can.
        </p>
        <Button
          type="button"
          variant="link"
          onClick={onReset}
          className="text-foreground h-auto rounded-none p-0 underline underline-offset-4"
        >
          <ArrowLeft aria-hidden="true" />
          Send another message
        </Button>
      </div>
    );
  }

  const error = state && !state.success ? state.message : null;

  // Submit through onSubmit rather than <form action>, which resets the form
  // after every send. A failed send must keep what the visitor typed (a reset
  // select also jumps to its first option). A sent form is remounted instead.
  function handleSubmit(event) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  return (
    <form onSubmit={handleSubmit} className="flex-1" aria-busy={isPending}>
      {/* Honeypot, hidden from people and assistive tech (see sendMessage). */}
      <input
        type="checkbox"
        name="botcheck"
        className="hidden"
        style={{ display: "none" }}
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
      />
      <fieldset disabled={isPending} className="contents">
        <FieldGroup>
          <Field className="gap-2">
            <FieldLabel htmlFor="contact-name" className="uppercase">
              Name
            </FieldLabel>
            <Input
              type="text"
              id="contact-name"
              name="name"
              autoComplete="name"
              required
              placeholder="Your name"
              className="rounded-none"
            />
          </Field>
          <Field className="gap-2">
            <FieldLabel htmlFor="contact-email" className="uppercase">
              Email
            </FieldLabel>
            <Input
              type="email"
              id="contact-email"
              name="email"
              autoComplete="email"
              required
              placeholder="Your email"
              className="rounded-none"
            />
          </Field>
          <Field className="gap-2">
            <FieldLabel htmlFor="contact-reason" className="uppercase">
              Reason
            </FieldLabel>
            <div className="relative">
              <select
                id="contact-reason"
                name="reason"
                defaultValue=""
                required
                className={cn(
                  "border-input h-9 w-full min-w-0 appearance-none rounded-none border bg-transparent py-1 pr-9 pl-2.5 text-base shadow-xs transition-[color,box-shadow] outline-none md:text-sm",
                  "focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-3",
                  "disabled:cursor-not-allowed disabled:opacity-50",
                  "dark:bg-input/30 [&>option]:bg-background [&>option]:text-foreground invalid:text-muted-foreground"
                )}
              >
                <option value="" disabled>
                  What's this about?
                </option>
                {contactReasons.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="text-muted-foreground pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2"
              />
            </div>
          </Field>
          <Field className="gap-2">
            <FieldLabel htmlFor="contact-message" className="uppercase">
              Message
            </FieldLabel>
            <Textarea
              id="contact-message"
              name="message"
              required
              placeholder="Your message..."
              className="rounded-none"
            />
          </Field>
          {error && (
            <div
              role="alert"
              className="border-destructive text-destructive border-l-2 py-1 pl-3 text-sm"
            >
              <p>{error}</p>
              <p className="text-muted-foreground mt-1">
                You can also email me at{" "}
                <a
                  href={`mailto:${personalInfo.email}`}
                  className="text-foreground underline underline-offset-4"
                >
                  {personalInfo.email}
                </a>
                .
              </p>
            </div>
          )}
          <Field className="w-44">
            <Button type="submit" className="rounded-none">
              {isPending ? (
                <>
                  <LoaderCircle className="animate-spin" aria-hidden="true" />
                  Sending…
                </>
              ) : (
                "Send Message"
              )}
            </Button>
          </Field>
        </FieldGroup>
      </fieldset>
    </form>
  );
}

export default function Contact() {
  // Remounting the form clears it after a successful send.
  const [formKey, setFormKey] = useState(0);

  return (
    <section
      id="contact"
      className="flex flex-col justify-center gap-8 bg-transparent px-4 py-20 sm:px-0 md:flex-row"
    >
      <div className="w-full space-y-2 md:w-[30%] md:space-y-4">
        <h2 className="text-foreground font-display text-start text-base font-medium md:text-2xl">
          Get in Touch
        </h2>
        <p className="text-muted-foreground text-sm md:text-base">
          Have a question or want to work together? Fill out the form below and
          I'll get back to you as soon as possible.
        </p>
      </div>
      <ContactForm key={formKey} onReset={() => setFormKey((k) => k + 1)} />
    </section>
  );
}
