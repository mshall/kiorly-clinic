import { create } from "zustand";

/**
 * Set when the API answered 401 MFA_SETUP_REQUIRED. While set, ProtectedRoute sends the user to the
 * dedicated enrollment page (the only way forward besides signing out). Not persisted: the next
 * blocked request re-sets it after a reload.
 */
interface MfaSetupState {
  required: boolean;
  markRequired: () => void;
  clear: () => void;
}

export const useMfaSetupStore = create<MfaSetupState>((set) => ({
  required: false,
  markRequired: () => set({ required: true }),
  clear: () => set({ required: false }),
}));
