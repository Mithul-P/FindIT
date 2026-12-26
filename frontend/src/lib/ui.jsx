import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { isDark, watchTheme } from "./theme";
import { photoBackdrop } from "./backdrop";

const UiCtx = createContext(null);
export const useUi = () => useContext(UiCtx);
export const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Toast messages, the confirm dialog, and the blurred photo behind every page. */
export function UiProvider({ children }) {
  const [toastText, setToast] = useState("");
  const [up, setUp] = useState(false);
  const [question, setQuestion] = useState(null);
  const [backdrop, setBackdrop] = useState(null);
  const timer = useRef();

  const toast = useCallback((text) => {
    setToast(text);
    setUp(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setUp(false), 3600);
  }, []);

  // Resolves to null when cancelled, or { note } when confirmed.
  const ask = useCallback((q) => new Promise((resolve) => setQuestion({ ...q, resolve })), []);
  const answer = (value) => { question.resolve(value); setQuestion(null); };

  return (
    <UiCtx.Provider value={{ toast, ask, setBackdrop }}>
      <Sky photo={backdrop} />
      {children}
      {question && <Ask {...question} onAnswer={answer} />}
      <div className={`toast${up ? " up" : ""}`} role="status">{toastText}</div>
    </UiCtx.Provider>
  );
}

/** Puts this photo behind the glass while the calling page is open. */
export function useBackdrop(url) {
  const { setBackdrop } = useUi();
  useEffect(() => {
    if (!url) return;
    setBackdrop(url);
    return () => setBackdrop(null);
  }, [url, setBackdrop]);
}

export function useTitle(title) {
  useEffect(() => { document.title = title ? `${title} | FindIt` : "FindIt, campus lost and found"; }, [title]);
}

function Sky({ photo }) {
  const [dark, setDark] = useState(isDark);
  const [layers, setLayers] = useState({ on: 0, src: ["", ""] });
  useEffect(() => watchTheme(() => setDark(isDark())), []);
  useEffect(() => {
    let live = true;
    const home = `/backdrop/${dark ? "dark" : "light"}.webp`;
    const show = (src) => live && setLayers((l) => (l.src[l.on] === src ? l : { on: 1 - l.on, src: l.on ? [src, l.src[1]] : [l.src[0], src] }));
    if (photo) photoBackdrop(photo, dark).then(show, () => show(home));
    else show(home);
    return () => { live = false; };
  }, [photo, dark]);
  return (
    <div className="sky" aria-hidden="true">
      {layers.src.map((src, i) => <i key={i} className={i === layers.on ? "on" : ""} style={src ? { backgroundImage: `url("${src}")` } : undefined} />)}
    </div>
  );
}

function Ask({ title, text, action, note, onAnswer }) {
  const box = useRef();
  const [value, setValue] = useState("");
  useEffect(() => { box.current.showModal(); }, []);
  return (
    <dialog ref={box} className="ask" aria-labelledby="ask-title" onCancel={(e) => { e.preventDefault(); onAnswer(null); }}
      onClick={(e) => { if (e.target === box.current) onAnswer(null); }}>
      <form onSubmit={(e) => { e.preventDefault(); onAnswer({ note: value.trim() }); }}>
        <h2 id="ask-title">{title}</h2>
        {text && <p>{text}</p>}
        {note && (
          <div className="field">
            <label htmlFor="ask-note">{note}</label>
            <div className="in"><textarea id="ask-note" rows={2} maxLength={2000} value={value} onChange={(e) => setValue(e.target.value)} /></div>
          </div>
        )}
        <div className="row">
          <button className="btn small">{action}</button>
          <button type="button" className="btn small ghost" onClick={() => onAnswer(null)}>Cancel</button>
        </div>
      </form>
    </dialog>
  );
}
