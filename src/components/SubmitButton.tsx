"use client";

import { useFormStatus } from "react-dom";
import Plane from "./Plane";

/**
 * A form's submit button that shows the request is on its way: a plane in
 * flight and a "doing it" label, disabled so it cannot be sent twice. Must sit
 * inside the <form> it submits.
 */
export default function SubmitButton({
  children,
  pendingLabel,
  className = "",
  formAction,
  formNoValidate,
  style,
}: {
  children: React.ReactNode;
  /** What is happening, e.g. "Building your itinerary…". */
  pendingLabel: string;
  className?: string;
  formAction?: (formData: FormData) => void | Promise<void>;
  formNoValidate?: boolean;
  style?: React.CSSProperties;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      formAction={formAction}
      formNoValidate={formNoValidate}
      disabled={pending}
      aria-busy={pending}
      style={style}
      className={`${className} inline-flex items-center justify-center gap-2 disabled:cursor-wait disabled:opacity-90`}
    >
      {pending ? (
        <>
          <Plane size={16} className="plane-hop" />
          <span>{pendingLabel}</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}
