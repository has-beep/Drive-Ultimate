import React, { useState, useEffect } from "react";
import { dbService } from "../services/db";
import { Shield, Trash2, X, Users, AlertCircle } from "lucide-react";

export default function AdminPanel({ folderId, onClose }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadUsers = async () => {
    try {
      setLoading(true);
      const profiles = await dbService.getUserProfiles(folderId);
      setUsers(profiles);
    } catch (e) {
      setError("Failed to load user profiles.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, [folderId]);

  const handleDeleteUser = async (username) => {
    if (confirm(`Are you sure you want to delete profile "${username}"? They will lose access if they have a password-protected account.`)) {
      try {
        await dbService.deleteUserProfile(folderId, username);
        // Refresh list
        loadUsers();
      } catch (err) {
        setError(`Failed to delete user profile ${username}.`);
      }
    }
  };

  return (
    <div className="modal-overlay animate-fade-in" style={{ zIndex: 1100 }}>
      <div className="modal-content glass-card animate-slide-up" style={{ maxWidth: "450px" }}>
        <button 
          className="lightbox-close" 
          onClick={onClose}
          style={{ top: "12px", right: "12px", left: "auto", width: "32px", height: "32px" }}
        >
          <X size={16} />
        </button>

        <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "20px" }}>
          <div className="import-icon-container" style={{ margin: 0, width: "40px", height: "40px" }}>
            <Shield size={20} />
          </div>
          <h2 style={{ fontSize: "18px", margin: 0 }}>Gallery Settings (Admin)</h2>
        </div>

        <p className="import-subtitle" style={{ textAlign: "left", marginBottom: "16px" }}>
          Manage user profiles in this family gallery. Deleting a password-protected profile resets their account.
        </p>

        {error && (
          <div style={{ color: "var(--accent-pink)", fontSize: "14px", marginBottom: "16px", display: "flex", gap: "6px", alignItems: "center" }}>
            <AlertCircle size={16} /> {error}
          </div>
        )}

        <div style={{ border: "1px solid var(--border-muted)", borderRadius: "var(--radius-sm)", background: "rgba(0,0,0,0.2)", maxHeight: "250px", overflowY: "auto" }}>
          {loading ? (
            <div style={{ padding: "20px", textAlign: "center", color: "var(--text-secondary)" }}>
              Loading users...
            </div>
          ) : users.length === 0 ? (
            <div style={{ padding: "20px", textAlign: "center", color: "var(--text-secondary)" }}>
              No user profiles registered yet.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column" }}>
              {users.map((u, i) => (
                <div 
                  key={i} 
                  style={{ 
                    display: "flex", 
                    justifyContent: "space-between", 
                    alignItems: "center", 
                    padding: "12px 16px", 
                    borderBottom: i === users.length - 1 ? "none" : "1px solid var(--border-muted)" 
                  }}
                >
                  <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                    <span style={{ fontWeight: 600, fontSize: "14px", color: "var(--text-primary)" }}>{u.username}</span>
                    <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                      {u.password ? "🔒 Password Protected" : "🔓 Passwordless"}
                    </span>
                  </div>
                  <button 
                    className="delete-comment-btn" 
                    onClick={() => handleDeleteUser(u.username)}
                    title="Delete profile"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div style={{ marginTop: "24px", display: "flex", justifyContent: "flex-end" }}>
          <button className="btn btn-secondary" onClick={onClose}>
            Close Settings
          </button>
        </div>
      </div>
    </div>
  );
}
