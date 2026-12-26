import { useState } from "react";

/** A labelled input. `error` replaces the help line and marks the input invalid. */
export default function Field({ id, label, help, error, aside, type = "text", area = false, ...rest }) {
  const [seen, setSeen] = useState(false);
  const Tag = area ? "textarea" : "input";
  const secret = type === "password";
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {aside}
      <div className="in">
        <Tag id={id} type={area ? undefined : secret && seen ? "text" : type} aria-invalid={error ? true : undefined} aria-describedby={error || help ? `${id}-help` : undefined} {...rest} />
        {secret && <button type="button" className="show" onClick={() => setSeen(!seen)} aria-label={seen ? "Hide password" : "Show password"}>{seen ? "Hide" : "Show"}</button>}
      </div>
      {(error || help) && <p id={`${id}-help`} className={`help${error ? " err" : ""}`}>{error || help}</p>}
    </div>
  );
}
