const OTP_LOGIN_STATE_KEY = "enamora-pending-otp-login";

export const saveOtpLoginState = (state) => {
  if (!state?.userId || !state?.otpChallenge) return false;

  try {
    sessionStorage.setItem(
      OTP_LOGIN_STATE_KEY,
      JSON.stringify({
        userId: String(state.userId),
        otpChallenge: state.otpChallenge,
        email: state.email || "",
        fullName: state.fullName || "",
        resendCooldown: Number(state.resendCooldown) || 0,
        expiresAt: state.expiresAt || null,
      }),
    );
    return true;
  } catch {
    return false;
  }
};

export const readOtpLoginState = () => {
  try {
    const state = JSON.parse(sessionStorage.getItem(OTP_LOGIN_STATE_KEY) || "null");
    if (!state?.userId || !state?.otpChallenge) return null;
    if (state.expiresAt && Date.now() > new Date(state.expiresAt).getTime()) {
      clearOtpLoginState();
      return null;
    }
    return state;
  } catch {
    return null;
  }
};

export const clearOtpLoginState = () => {
  try {
    sessionStorage.removeItem(OTP_LOGIN_STATE_KEY);
  } catch {
    // Storage can be unavailable in restricted browser contexts.
  }
};