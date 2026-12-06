(function () {
  const googleBtn = document.getElementById("google-signin-btn");
  const signOutBtn = document.getElementById("signout-btn");
  const errorBox = document.getElementById("auth-error");

  function showError(message) {
    if (!errorBox) return;
    errorBox.textContent = message;
    errorBox.hidden = false;
  }

  if (googleBtn) {
    googleBtn.addEventListener("click", async () => {
      if (errorBox) errorBox.hidden = true;
      googleBtn.setAttribute("disabled", "true");
      const callbackURL = googleBtn.getAttribute("data-callback-url") || "/account";

      try {
        const res = await fetch("/api/auth/sign-in/social", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            provider: "google",
            callbackURL,
            errorCallbackURL: "/sign-in?error=oauth",
          }),
        });

        const payload = await res.json().catch(() => null);
        if (!res.ok || !payload || typeof payload.url !== "string") {
          showError(
            payload?.message || "Could not start Google sign-in right now. Please try again.",
          );
          googleBtn.removeAttribute("disabled");
          return;
        }

        window.location.assign(payload.url);
      } catch {
        showError("Network error starting Google sign-in. Please try again.");
        googleBtn.removeAttribute("disabled");
      }
    });
  }

  if (signOutBtn) {
    signOutBtn.addEventListener("click", async () => {
      if (errorBox) errorBox.hidden = true;
      signOutBtn.setAttribute("disabled", "true");
      try {
        const res = await fetch("/api/auth/sign-out", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        });
        if (!res.ok) {
          showError("Could not sign out right now. Please refresh and try again.");
          signOutBtn.removeAttribute("disabled");
          return;
        }
        window.location.assign("/");
      } catch {
        showError("Network error while signing out. Please try again.");
        signOutBtn.removeAttribute("disabled");
      }
    });
  }
})();
