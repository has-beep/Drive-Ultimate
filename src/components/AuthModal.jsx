import React, { useState, useEffect } from "react";
import { dbService } from "../services/db";
import { Lock, User, AlertCircle, ShieldAlert, X } from "lucide-react";

export default function AuthModal({ 
  folderId, 
  onLogin, 
  isAdminSetupRequired, 
  onAdminCreated,
  onClose 
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // If Admin Setup is required, they must enter a name and password
  const handleFormSubmit = async (e) => {
    e.preventDefault();
    if (!username.trim()) return;

    setError("");
    setLoading(true);

    try {
      if (isAdminSetupRequired) {
        if (!password.trim()) {
          setError("Admin account requires a password.");
          setLoading(false);
          return;
        }
        // Save gallery metadata, setting this user as admin
        await dbService.saveGallery(folderId, username.trim(), password);
        // Also register their user profile
        await dbService.createUserProfile(folderId, username.trim(), password);
        onAdminCreated(username.trim());
        return;
      }

      // Standard user login / profile creation
      const existingUser = await dbService.getUserProfile(folderId, username.trim());

      if (existingUser) {
        // User exists: verify credentials
        if (existingUser.password) {
          if (existingUser.password === password) {
            // Password matches, log in as admin or standard user
            const gallery = await dbService.getGallery(folderId);
            const isUserAdmin = gallery && gallery.adminName.toLowerCase() === existingUser.username.toLowerCase();
            onLogin(existingUser.username, isUserAdmin);
          } else {
            setError("Incorrect password. This name is protected.");
          }
        } else {
          // Passwordless account, log in directly
          onLogin(existingUser.username, false);
        }
      } else {
        // User doesn't exist: create new account (either passwordless or protected)
        await dbService.createUserProfile(
          folderId,
          username.trim(),
          password.trim() ? password : null
        );
        onLogin(username.trim(), false);
      }
    } catch (err) {
      setError("Failed to sign in. Please try again.");
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay animate-fade-in">
      <div className="modal-content glass-card animate-slide-up" style={{ maxWidth: "380px", position: "relative" }}>
        
        {/* Close Button (Disabled for initial admin setup to ensure admin is created) */}
        {!isAdminSetupRequired && onClose && (
          <button 
            className="lightbox-close" 
            onClick={onClose}
            style={{ top: "12px", right: "12px", left: "auto", width: "32px", height: "32px" }}
            title="Browse as Guest"
          >
            <X size={16} />
          </button>
        )}

        {isAdminSetupRequired ? (
          <div>
            <div className="import-icon-container" style={{ background: "rgba(236, 72, 153, 0.15)", color: "var(--accent-pink)" }}>
              <ShieldAlert size={28} />
            </div>
            <h2 className="import-title" style={{ fontSize: "20px" }}>Create Admin Profile</h2>
            <p className="import-subtitle">
              Configure the owner account for this gallery. You can use these details to delete profiles or moderate comments.
            </p>

            <form onSubmit={handleFormSubmit}>
              <div className="form-group">
                <label className="form-label">Admin Name</label>
                <div style={{ position: "relative" }}>
                  <User size={18} style={{ position: "absolute", left: "12px", top: "14px", color: "var(--text-muted)" }} />
                  <input
                    type="text"
                    className="input-field"
                    style={{ paddingLeft: "40px" }}
                    placeholder="e.g. Mom / Dad / Admin"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Admin Password</label>
                <div style={{ position: "relative" }}>
                  <Lock size={18} style={{ position: "absolute", left: "12px", top: "14px", color: "var(--text-muted)" }} />
                  <input
                    type="password"
                    className="input-field"
                    style={{ paddingLeft: "40px" }}
                    placeholder="Create admin password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>
              </div>

              {error && (
                <div style={{ color: "var(--accent-pink)", fontSize: "14px", marginBottom: "16px", display: "flex", gap: "6px", alignItems: "center" }}>
                  <AlertCircle size={16} /> {error}
                </div>
              )}

              <button type="submit" className="btn btn-primary" style={{ width: "100%" }} disabled={loading}>
                {loading ? "Initializing..." : "Create & Start Gallery"}
              </button>
            </form>
          </div>
        ) : (
          <div>
            <h2 className="import-title" style={{ fontSize: "20px", marginBottom: "6px" }}>Join Gallery</h2>
            <p className="import-subtitle">
              Enter your name to start liking photos and recording voice notes.
            </p>

            <form onSubmit={handleFormSubmit}>
              <div className="form-group">
                <label className="form-label">Your Name</label>
                <div style={{ position: "relative" }}>
                  <User size={18} style={{ position: "absolute", left: "12px", top: "14px", color: "var(--text-muted)" }} />
                  <input
                    type="text"
                    className="input-field"
                    style={{ paddingLeft: "40px" }}
                    placeholder="e.g. Aunt Sarah / Lisa"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <label className="form-label">Password</label>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>(Optional)</span>
                </div>
                <div style={{ position: "relative" }}>
                  <Lock size={18} style={{ position: "absolute", left: "12px", top: "14px", color: "var(--text-muted)" }} />
                  <input
                    type="password"
                    className="input-field"
                    style={{ paddingLeft: "40px" }}
                    placeholder="Lock your profile (optional)"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
                <span style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "4px", display: "block" }}>
                  Leave password blank to sign in immediately without security.
                </span>
              </div>

              {error && (
                <div style={{ color: "var(--accent-pink)", fontSize: "14px", marginBottom: "16px", display: "flex", gap: "6px", alignItems: "center" }}>
                  <AlertCircle size={16} /> {error}
                </div>
              )}

              <button type="submit" className="btn btn-primary" style={{ width: "100%" }} disabled={loading}>
                {loading ? "Logging in..." : "Enter Gallery"}
              </button>

              <button 
                type="button" 
                className="btn btn-secondary" 
                style={{ width: "100%", marginTop: "10px" }} 
                onClick={onClose}
              >
                Browse as Guest
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
