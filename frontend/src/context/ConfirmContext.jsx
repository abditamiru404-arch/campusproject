import { createContext, useCallback, useContext, useState } from "react";
import ConfirmDialog from "../Components/ConfirmDialog";

const ConfirmContext = createContext(null);

export const useConfirm = () => {
  const context = useContext(ConfirmContext);
  if (!context) {
    // Fail loudly in development instead of silently returning undefined and
    // crashing the click handler at a random later point.
    throw new Error("useConfirm must be used inside <ConfirmProvider>");
  }
  return context;
};

const INITIAL = {
  isOpen: false,
  title: "",
  message: "",
  confirmLabel: "Confirm",
  cancelLabel: "Cancel",
  tone: "danger",
  onConfirm: null,
};

export const ConfirmProvider = ({ children }) => {
  const [dialog, setDialog] = useState(INITIAL);

  /** showConfirm({ title, message, confirmLabel, tone, onConfirm }) */
  const showConfirm = useCallback((options) => {
    setDialog({ ...INITIAL, ...options, isOpen: true });
  }, []);

  const close = useCallback(() => setDialog((prev) => ({ ...prev, isOpen: false })), []);

  const handleConfirm = useCallback(() => {
    dialog.onConfirm?.();
    close();
  }, [dialog, close]);

  return (
    <ConfirmContext.Provider value={{ showConfirm }}>
      {children}

      <ConfirmDialog
        isOpen={dialog.isOpen}
        title={dialog.title}
        message={dialog.message}
        confirmLabel={dialog.confirmLabel}
        cancelLabel={dialog.cancelLabel}
        tone={dialog.tone}
        onConfirm={handleConfirm}
        onCancel={close}
      />
    </ConfirmContext.Provider>
  );
};
