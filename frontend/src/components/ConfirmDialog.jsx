import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

const ConfirmContext = createContext(null);

const noop = () => {};

export const ConfirmProvider = ({ children }) => {
  const [state, setState] = useState(null); // { options, resolve }
  const [inputValue, setInputValue] = useState("");
  const cancelRef = useRef(null);
  const confirmRef = useRef(null);
  const inputRef = useRef(null);

  const confirm = useCallback((options = {}) => {
    return new Promise((resolve) => {
      setInputValue(options.inputDefault || "");
      setState({ options, resolve });
    });
  }, []);

  const close = useCallback((result) => {
    setState((prev) => {
      if (prev) prev.resolve(result);
      return null;
    });
  }, []);

  const onCancel = useCallback(() => {
    // input mode resolves to null; confirm mode resolves to false
    close(state?.options?.input ? null : false);
  }, [close, state]);

  const onConfirm = useCallback(() => {
    if (!state) return;
    if (state.options.input) {
      const value = inputValue;
      if (state.options.inputRequired && !value.trim()) return;
      close(value);
    } else {
      close(true);
    }
  }, [close, inputValue, state]);

  // Focus management
  useEffect(() => {
    if (!state) return;
    const t = setTimeout(() => {
      if (state.options.input && inputRef.current) {
        inputRef.current.focus();
      } else if (state.options.danger) {
        (cancelRef.current || confirmRef.current)?.focus();
      } else {
        (confirmRef.current || cancelRef.current)?.focus();
      }
    }, 0);
    return () => clearTimeout(t);
  }, [state]);

  // Esc to cancel
  useEffect(() => {
    if (!state) return;
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state, onCancel]);

  const opts = state?.options || {};
  const isInput = Boolean(opts.input);
  const isDanger = Boolean(opts.danger);
  const isInfo = Boolean(opts.info); // info-style: single OK button
  const confirmLabel = opts.confirmLabel || (isInfo ? "OK" : "Confirm");
  const cancelLabel = opts.cancelLabel ?? (isInfo ? null : "Cancel");
  const title = opts.title || (isInfo ? "Notice" : "Please confirm");
  const message = opts.message || "";

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {state && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onCancel();
          }}
          data-testid="confirm-dialog-overlay"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-dialog-title"
            data-testid="confirm-dialog"
            className="relative w-full max-w-md bg-[#FAF5EF] border border-amber-200/80 rounded-2xl shadow-2xl overflow-hidden"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="p-5 bg-amber-100/50 border-b border-amber-200/60">
              <h3 id="confirm-dialog-title" data-testid="confirm-dialog-title" className="text-base font-bold text-stone-900 font-serif">
                {title}
              </h3>
            </div>

            <div className="p-6 space-y-4 text-sm text-stone-700">
              {message && (
                <p data-testid="confirm-dialog-message" className="whitespace-pre-line leading-relaxed">{message}</p>
              )}

              {isInput && (
                <div>
                  {opts.inputLabel && (
                    <label className="text-xs font-semibold text-stone-700 mb-1 block">{opts.inputLabel}</label>
                  )}
                  <textarea
                    ref={inputRef}
                    data-testid="confirm-dialog-input"
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    placeholder={opts.inputPlaceholder || ""}
                    rows={3}
                    className="w-full bg-amber-50/60 border border-amber-200 rounded-xl px-3 py-2 text-sm text-stone-800 focus:outline-none focus:bg-white focus:border-amber-500"
                  />
                </div>
              )}

              <div className="flex gap-3 pt-1 justify-end">
                {cancelLabel !== null && (
                  <button
                    ref={cancelRef}
                    type="button"
                    data-testid="confirm-dialog-cancel"
                    onClick={onCancel}
                    className="px-5 py-2.5 bg-white hover:bg-amber-50 text-stone-700 font-bold text-xs rounded-xl border border-amber-200 transition-all"
                  >
                    {cancelLabel}
                  </button>
                )}
                <button
                  ref={confirmRef}
                  type="button"
                  data-testid="confirm-dialog-confirm"
                  onClick={onConfirm}
                  className={
                    isDanger
                      ? "px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl shadow-md transition-all"
                      : "px-5 py-2.5 bg-gradient-to-r from-amber-700 via-orange-700 to-amber-900 hover:from-amber-600 hover:to-orange-800 text-white font-bold text-xs rounded-xl shadow-md transition-all"
                  }
                >
                  {confirmLabel}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
};

export const useConfirm = () => {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error("useConfirm must be used within a ConfirmProvider");
  return ctx;
};
