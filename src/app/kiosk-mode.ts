const kioskModeKey = "campus-os.kiosk-mode";

export const activateKioskMode = () => window.sessionStorage.setItem(kioskModeKey, "active");
export const deactivateKioskMode = () => window.sessionStorage.removeItem(kioskModeKey);
export const isKioskModeActive = () => window.sessionStorage.getItem(kioskModeKey) === "active";
