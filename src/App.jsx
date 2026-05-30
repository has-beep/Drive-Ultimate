import React, { useState, useEffect, useRef } from "react";
import { 
  parseFolderId, fetchFolderImages 
} from "./services/gdrive";
import { dbService } from "./services/db";
import { isFirebaseEnabled } from "./firebase";
import AuthModal from "./components/AuthModal";
import VoicePlayer from "./components/VoicePlayer";
import VoiceRecorder from "./components/VoiceRecorder";
import AdminPanel from "./components/AdminPanel";
import { 
  Heart, MessageSquare, Share2, Send, Image as ImageIcon, Sparkles, LogOut, Settings, Play, ArrowLeft, ArrowRight, X, ShieldAlert, Folder, ChevronLeft, Trash2, Smile, Check, Copy, ExternalLink, Maximize2, Minimize2 
} from "lucide-react";
import "./App.css";

// Aggregated reaction emoji map
const REACTION_EMOJIS = {
  like: "👍",
  love: "❤️",
  haha: "😂",
  party: "🎉",
  wow: "😮",
  sad: "😢"
};

// Curated reaction GIFs for quick senior-friendly sharing
const CURATED_GIFS = {
  "😂 Funny": [
    "https://media.giphy.com/media/3o7TKSjRrfIPjei1nG/200.gif",
    "https://media.giphy.com/media/26n6Gx9moCgs1pUuk/200.gif",
    "https://media.giphy.com/media/10yIEN8cMn4i9W/200.gif",
    "https://media.giphy.com/media/31q3gIWJOTTe/200.gif"
  ],
  "❤️ Love": [
    "https://media.giphy.com/media/l4pTdcifPzcEtTWAb6/200.gif",
    "https://media.giphy.com/media/XpgXZbq2ZmMjb7G6ho/200.gif",
    "https://media.giphy.com/media/5GovlcmK2QBY4/200.gif",
    "https://media.giphy.com/media/I1S69yA1961Y4/200.gif"
  ],
  "🎉 Party": [
    "https://media.giphy.com/media/kyLYXonQYYfwYDIeZl/200.gif",
    "https://media.giphy.com/media/l117Hrg5c34gJxzHy/200.gif",
    "https://media.giphy.com/media/g9582DNuQppxC/200.gif",
    "https://media.giphy.com/media/26tPplGWjN0x9JIDy/200.gif"
  ],
  "😮 Wow": [
    "https://media.giphy.com/media/PUBxelwT57jsQ/200.gif",
    "https://media.giphy.com/media/cl90q5wYv8lsQ/200.gif",
    "https://media.giphy.com/media/l3q2K1M6y84RUOi1G/200.gif",
    "https://media.giphy.com/media/12NUBkCXkq05Ak/200.gif"
  ],
  "😢 Sad": [
    "https://media.giphy.com/media/OPU6wUKdXaoVy/200.gif",
    "https://media.giphy.com/media/102Acq7yq9hJqE/200.gif",
    "https://media.giphy.com/media/9Y5BbDSkSTiY8/200.gif",
    "https://media.giphy.com/media/d2lcHJTG5TGIg/200.gif"
  ],
  "🏠 Family": [
    "https://media.giphy.com/media/143v0Z47rDKTJK/200.gif",
    "https://media.giphy.com/media/3o7abKhOpu0NXS3HLG/200.gif",
    "https://media.giphy.com/media/xT0GqjeyZyHxEDyfGE/200.gif",
    "https://media.giphy.com/media/3o6ozqyD5qap1aqWli/200.gif"
  ]
};

// Helper to append cache-busting query parameter for retry loads
const getBustedUrl = (url, retryCount) => {
  if (!url) return "";
  if (!retryCount) return url;
  const separator = url.includes("?") ? "&" : "?";
  return `${url}${separator}t=${retryCount}`;
};

export default function App() {
  // Root GDrive Link state (represents the main gallery context)
  const [rootFolderId, setRootFolderId] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("gallery") || "";
  });

  // Current GDrive Folder state (represents the sub-album we are currently looking at)
  const [currentFolderId, setCurrentFolderId] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("album") || params.get("gallery") || "";
  });

  // Keep track of parent folder ID to navigate back
  const [parentFolderId, setParentFolderId] = useState("");

  // Input field state for homepage
  const [gdriveInput, setGdriveInput] = useState("");
  
  // App statuses
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [photos, setPhotos] = useState([]);
  
  // User state (tied strictly to rootFolderId)
  const [currentUser, setCurrentUser] = useState(() => {
    return localStorage.getItem(`gallery_user_${rootFolderId}`) || "";
  });
  const [isAdmin, setIsAdmin] = useState(() => {
    return localStorage.getItem(`gallery_is_admin_${rootFolderId}`) === "true";
  });
  const [isAdminSetupRequired, setIsAdminSetupRequired] = useState(false);
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  
  // Controls visibility of the login/profile dialog
  const [showAuthModal, setShowAuthModal] = useState(() => {
    return !localStorage.getItem(`gallery_user_${rootFolderId}`);
  });

  // Social interactions (Real-time synced)
  const [likes, setLikes] = useState({});
  const [reactions, setReactions] = useState({});
  const [comments, setComments] = useState([]);

  // UI state
  const [selectedPhotoId, setSelectedPhotoId] = useState(null);
  const [commentInput, setCommentInput] = useState("");
  const [isUploadingVoice, setIsUploadingVoice] = useState(false);
  const [sortBy, setSortBy] = useState("name-asc");
  const [isPresentationMode, setIsPresentationMode] = useState(false);
  const [playingVoiceCommentId, setPlayingVoiceCommentId] = useState(null);
  const [isCinemaMode, setIsCinemaMode] = useState(false);
  
  // New Emote, GIF and Share UI states
  const [showReactionPanelPhotoId, setShowReactionPanelPhotoId] = useState(null);
  const [slideshowProgress, setSlideshowProgress] = useState(0);
  const [showGifPicker, setShowGifPicker] = useState(false);
  const [gifSearchQuery, setGifSearchQuery] = useState("");
  const [gifCategory, setGifCategory] = useState("😂 Funny");
  const [gifResults, setGifResults] = useState([]);
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [visibleCount, setVisibleCount] = useState(24);
  
  // Image retry and recovery states
  const [failedImageIds, setFailedImageIds] = useState({});
  const [retryCounts, setRetryCounts] = useState({});
  const [lightboxFailed, setLightboxFailed] = useState(false);
  const [lightboxRetryCount, setLightboxRetryCount] = useState(0);
  const [customUrls, setCustomUrls] = useState({});
  
  const commentsEndRef = useRef(null);
  const touchStartRef = useRef(0);
  const presentationAudioRef = useRef(null);
  const slideshowTimerRef = useRef(null);

  // Derived variables defined before use in effects
  const subfolders = photos.filter(p => p.isFolder);
  const images = photos.filter(p => !p.isFolder);

  const sortedImages = [...images].sort((a, b) => {
    if (sortBy === "name-asc") {
      return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
    }
    if (sortBy === "name-desc") {
      return b.name.localeCompare(a.name, undefined, { numeric: true, sensitivity: 'base' });
    }
    if (sortBy === "likes-desc") {
      const likesA = (likes[a.id] || []).length;
      const likesB = (likes[b.id] || []).length;
      return likesB - likesA;
    }
    if (sortBy === "comments-desc") {
      const commentsA = comments.filter(c => c.fileId === a.id).length;
      const commentsB = comments.filter(c => c.fileId === b.id).length;
      return commentsB - commentsA;
    }
    return 0;
  });

  const currentPhoto = selectedPhotoId
    ? sortedImages.find(p => p.id === selectedPhotoId)
    : null;

  const selectedPhotoIndex = selectedPhotoId !== null && currentPhoto
    ? sortedImages.findIndex(p => p.id === selectedPhotoId)
    : null;

  const currentPhotoComments = currentPhoto 
    ? comments.filter(c => c.fileId === currentPhoto.id)
    : [];

  const totalReactionsCount = Object.values(reactions).reduce((acc, photoReactions) => {
    return acc + Object.keys(photoReactions).length;
  }, 0);

  const getLatestActivity = () => {
    let latest = null;
    let latestTime = 0;

    comments.forEach(c => {
      const t = new Date(c.timestamp).getTime();
      if (t > latestTime) {
        latestTime = t;
        latest = {
          type: "comment",
          author: c.authorName,
          detail: c.audioUrl ? "recorded a voice note" : (c.gifUrl ? "posted a GIF" : "wrote a message"),
          time: c.timestamp
        };
      }
    });

    return latest;
  };
  const latestActivity = getLatestActivity();

  const collageImages = sortedImages.slice(0, 3);


  // Sync URL parameters (gallery, album, active photo link)
  useEffect(() => {
    const url = new URL(window.location);
    if (rootFolderId) {
      url.searchParams.set("gallery", rootFolderId);
      if (currentFolderId && currentFolderId !== rootFolderId) {
        url.searchParams.set("album", currentFolderId);
      } else {
        url.searchParams.delete("album");
      }
      
      if (selectedPhotoId) {
        url.searchParams.set("photo", selectedPhotoId);
      } else {
        url.searchParams.delete("photo");
      }
      
      window.history.pushState({}, "", url);
    } else {
      url.searchParams.delete("gallery");
      url.searchParams.delete("album");
      url.searchParams.delete("photo");
      window.history.historyToken = ""; // clean up if needed
      window.history.pushState({}, "", url);
    }
  }, [rootFolderId, currentFolderId, selectedPhotoId]);

  // Sync user state details when rootFolderId changes
  useEffect(() => {
    if (rootFolderId) {
      const user = localStorage.getItem(`gallery_user_${rootFolderId}`) || "";
      setCurrentUser(user);
      setIsAdmin(localStorage.getItem(`gallery_is_admin_${rootFolderId}`) === "true");
      setShowAuthModal(!user);
    } else {
      setCurrentUser("");
      setIsAdmin(false);
      setShowAuthModal(false);
    }
  }, [rootFolderId]);

  // Check if the root gallery needs an admin to be registered
  useEffect(() => {
    if (!rootFolderId) return;

    const checkAdminStatus = async () => {
      try {
        const gallery = await dbService.getGallery(rootFolderId);
        setIsAdminSetupRequired(!gallery);
      } catch (e) {
        console.error("Could not fetch gallery admin details:", e);
      }
    };

    checkAdminStatus();
  }, [rootFolderId]);

  // Fetch photos for the currently selected folder
  useEffect(() => {
    if (!currentFolderId) {
      setPhotos([]);
      return;
    }
    setVisibleCount(24);

    const loadPhotos = async () => {
      setLoading(true);
      setError("");
      try {
        const files = await fetchFolderImages(currentFolderId);
        setPhotos(files);

        // Check if there is an active photo in the URL params to open immediately
        const params = new URLSearchParams(window.location.search);
        const photoId = params.get("photo");
        if (photoId) {
          setSelectedPhotoId(photoId);
        }
      } catch (err) {
        setError(err.message || "Failed to load photos. Please check GDrive link permissions.");
      } finally {
        setLoading(false);
      }
    };

    loadPhotos();
  }, [currentFolderId]);

  // Reset lightbox failure states when photo selection changes
  useEffect(() => {
    setLightboxFailed(false);
    setLightboxRetryCount(0);
  }, [selectedPhotoId]);

  // Subscribe to likes and comments real-time streams for root gallery
  useEffect(() => {
    if (!rootFolderId) return;

    const unsubscribeLikes = dbService.subscribeLikes(rootFolderId, (newLikes) => {
      setLikes(newLikes);
    });

    const unsubscribeReactions = dbService.subscribeReactions(rootFolderId, (newReactions) => {
      setReactions(newReactions);
    });

    const unsubscribeComments = dbService.subscribeComments(rootFolderId, (newComments) => {
      setComments(newComments);
      // Scroll comments to bottom
      setTimeout(() => {
        commentsEndRef.current?.scrollIntoView({ behavior: "smooth" });
      }, 100);
    });

    return () => {
      unsubscribeLikes();
      unsubscribeReactions();
      unsubscribeComments();
    };
  }, [rootFolderId]);

  // Debounced GIPHY API search fetcher
  useEffect(() => {
    if (!gifSearchQuery.trim()) {
      setGifResults(CURATED_GIFS[gifCategory] || []);
      return;
    }

    const delayDebounce = setTimeout(async () => {
      try {
        const response = await fetch(
          `https://api.giphy.com/v1/gifs/search?api_key=dc6zaTOxFJmzC&q=${encodeURIComponent(gifSearchQuery)}&limit=15&rating=g`
        );
        const data = await response.json();
        if (data && data.data) {
          const urls = data.data.map(item => item.images.fixed_height_small.url || item.images.fixed_height.url);
          setGifResults(urls);
        } else {
          setGifResults([]);
        }
      } catch (err) {
        console.error("Giphy search failed:", err);
        setGifResults([]);
      }
    }, 500);

    return () => clearTimeout(delayDebounce);
  }, [gifSearchQuery, gifCategory]);

  // Handle new gallery import
  const handleImportGallery = async (e) => {
    e.preventDefault();
    setError("");
    const parsedId = parseFolderId(gdriveInput);
    
    if (!parsedId) {
      setError("Invalid Google Drive folder link. Make sure it contains a folder ID.");
      return;
    }
    
    setRootFolderId(parsedId);
    setCurrentFolderId(parsedId);
  };

  // User auth login completed
  const handleLogin = (username, isUserAdmin) => {
    setCurrentUser(username);
    setIsAdmin(isUserAdmin);
    localStorage.setItem(`gallery_user_${rootFolderId}`, username);
    localStorage.setItem(`gallery_is_admin_${rootFolderId}`, isUserAdmin ? "true" : "false");
    setShowAuthModal(false);
  };

  // User logging out
  const handleLogout = () => {
    localStorage.removeItem(`gallery_user_${rootFolderId}`);
    localStorage.removeItem(`gallery_is_admin_${rootFolderId}`);
    setCurrentUser("");
    setIsAdmin(false);
    setShowAuthModal(true);
  };

  // Initialize Gallery Admin (First paste)
  const handleAdminCreated = (adminUsername) => {
    setIsAdminSetupRequired(false);
    handleLogin(adminUsername, true);
  };

  // Helpers for reactions grouping
  const getPhotoReactionsInfo = (photoId) => {
    const photoReactions = reactions[photoId] || {};
    const totalCount = Object.keys(photoReactions).length;
    
    const grouped = {};
    Object.entries(photoReactions).forEach(([user, type]) => {
      if (!grouped[type]) grouped[type] = [];
      grouped[type].push(user);
    });
    
    const userReaction = currentUser ? photoReactions[currentUser] : null;
    
    return { totalCount, grouped, userReaction };
  };

  // Handle reaction toggle
  const handleToggleReaction = async (fileId, reactionType) => {
    if (!currentUser) {
      setShowAuthModal(true);
      return;
    }
    try {
      await dbService.toggleReaction(rootFolderId, fileId, currentUser, reactionType);
      setShowReactionPanelPhotoId(null);
    } catch (err) {
      console.error("Reaction toggle failed:", err);
    }
  };

  // Handle reloading of a failed grid card image
  const handleReloadImage = (photoId) => {
    setRetryCounts(prev => ({
      ...prev,
      [photoId]: (prev[photoId] || 0) + 1
    }));
    setFailedImageIds(prev => {
      const updated = { ...prev };
      delete updated[photoId];
      return updated;
    });
  };

  // Set custom URL override for a photo
  const handleSetCustomUrl = (photoId, newUrl) => {
    setCustomUrls(prev => ({
      ...prev,
      [photoId]: newUrl
    }));
    setFailedImageIds(prev => {
      const updated = { ...prev };
      delete updated[photoId];
      return updated;
    });
    setLightboxFailed(false);
  };

  // Toggle Like on currently selected image or grid card (legacy heart action maps to 'love' emote)
  const handleToggleLike = async (fileId) => {
    await handleToggleReaction(fileId, "love");
  };

  // Add a text comment
  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!commentInput.trim() || !currentPhoto) return;
    if (!currentUser) {
      setShowAuthModal(true);
      return;
    }
    
    const photo = currentPhoto;
    const text = commentInput.trim();
    setCommentInput("");

    try {
      await dbService.addComment(rootFolderId, photo.id, {
        authorName: currentUser,
        textContent: text
      });
    } catch (err) {
      console.error("Failed to add comment:", err);
    }
  };

  // Add a voice note comment
  const handleAddVoiceComment = async (audioBlob, duration) => {
    if (!currentPhoto) return;
    if (!currentUser) {
      setShowAuthModal(true);
      return;
    }
    
    setIsUploadingVoice(true);
    const photo = currentPhoto;

    try {
      // Upload audio to Firebase Storage / LocalMockDB
      const audioUrl = await dbService.uploadVoiceNote(rootFolderId, photo.id, audioBlob);
      
      // Save comment metadata to Firestore/LocalStorage
      await dbService.addComment(rootFolderId, photo.id, {
        authorName: currentUser,
        audioUrl,
        audioDuration: duration
      });
    } catch (err) {
      console.error("Voice comment upload failed:", err);
      alert("Failed to upload voice note. Please check database permissions.");
    } finally {
      setIsUploadingVoice(false);
    }
  };

  // Add a GIF comment
  const handleSendGifComment = async (gifUrl) => {
    if (!currentUser) {
      setShowAuthModal(true);
      return;
    }
    if (!currentPhoto) return;
    
    const photo = currentPhoto;
    const text = commentInput.trim();
    setCommentInput("");
    setShowGifPicker(false);
    setGifSearchQuery("");

    try {
      await dbService.addComment(rootFolderId, photo.id, {
        authorName: currentUser,
        textContent: text,
        gifUrl: gifUrl
      });
    } catch (err) {
      console.error("Failed to add GIF comment:", err);
    }
  };

  // Delete comment (Admins only)
  const handleDeleteComment = async (commentId) => {
    if (!isAdmin) return;
    if (confirm("Are you sure you want to delete this comment/voice note?")) {
      try {
        await dbService.deleteComment(commentId, rootFolderId);
      } catch (err) {
        console.error("Comment deletion failed:", err);
      }
    }
  };

  // Share Web/Multi-Platform Integration
  const handleShareGallery = () => {
    const shareUrl = window.location.href;
    const shareText = "Hey! Check out our family photos on Drive Ultimate. We can react and leave voice notes together!";
    
    if (navigator.share) {
      navigator.share({
        title: "Drive Ultimate",
        text: shareText,
        url: shareUrl
      }).catch((err) => {
        console.log("Native share failed or dismissed, opening dialog:", err);
        setShowShareModal(true);
      });
    } else {
      setShowShareModal(true);
    }
  };

  // Navigation within Lightbox
  const handleNextPhoto = () => {
    if (!selectedPhotoId) return;
    const currentIndex = sortedImages.findIndex(p => p.id === selectedPhotoId);
    if (currentIndex !== -1 && currentIndex < sortedImages.length - 1) {
      setSelectedPhotoId(sortedImages[currentIndex + 1].id);
    }
  };

  const handlePrevPhoto = () => {
    if (!selectedPhotoId) return;
    const currentIndex = sortedImages.findIndex(p => p.id === selectedPhotoId);
    if (currentIndex !== -1 && currentIndex > 0) {
      setSelectedPhotoId(sortedImages[currentIndex - 1].id);
    }
  };

  // Keyboard navigation listener (Left, Right, Escape)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (selectedPhotoId === null) return;
      if (e.key === "ArrowRight") {
        handleNextPhoto();
      } else if (e.key === "ArrowLeft") {
        handlePrevPhoto();
      } else if (e.key === "Escape") {
        setSelectedPhotoId(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedPhotoId]);

  // Touch Swipe Gesture handlers
  const handleTouchStart = (e) => {
    touchStartRef.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e) => {
    const touchEnd = e.changedTouches[0].clientX;
    const diff = touchStartRef.current - touchEnd;
    
    // Swipe threshold of 60px
    if (diff > 60) {
      handleNextPhoto();
    } else if (diff < -60) {
      handlePrevPhoto();
    }
  };

  // Presentation (Slideshow) Mode logic with sequential voice note playback
  useEffect(() => {
    if (!isPresentationMode || selectedPhotoIndex === null || !currentPhoto) {
      // Cleanup presentation resources
      if (slideshowTimerRef.current) clearTimeout(slideshowTimerRef.current);
      if (presentationAudioRef.current) {
        presentationAudioRef.current.pause();
        presentationAudioRef.current = null;
      }
      setPlayingVoiceCommentId(null);
      return;
    }

    const currentPhotoComments = comments.filter(c => c.fileId === currentPhoto.id);
    const voiceComments = currentPhotoComments.filter(c => c.audioUrl);
    // Sort oldest first (chronological order of who added it first)
    voiceComments.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

    if (voiceComments.length > 0) {
      let currentVoiceIdx = 0;

      const playNextVoice = () => {
        if (currentVoiceIdx < voiceComments.length) {
          const comment = voiceComments[currentVoiceIdx];
          setPlayingVoiceCommentId(comment.commentId);
          
          if (presentationAudioRef.current) {
            presentationAudioRef.current.pause();
          }
          
          presentationAudioRef.current = new Audio(comment.audioUrl);
          
          presentationAudioRef.current.addEventListener("ended", () => {
            currentVoiceIdx++;
            // 1 second pause between sequential voice notes
            slideshowTimerRef.current = setTimeout(playNextVoice, 1000);
          });

          presentationAudioRef.current.play().catch((err) => {
            console.error("Presentation audio playback failed:", err);
            // Auto skip if audio error
            currentVoiceIdx++;
            slideshowTimerRef.current = setTimeout(playNextVoice, 1000);
          });
        } else {
          // Finished all voice notes, wait 2.5 seconds and proceed to next photo
          setPlayingVoiceCommentId(null);
          slideshowTimerRef.current = setTimeout(() => {
            if (selectedPhotoIndex < sortedImages.length - 1) {
              handleNextPhoto();
            } else {
              setIsPresentationMode(false); // Stop at the end
            }
          }, 2500);
        }
      };

      playNextVoice();
    } else {
      // No voice notes, wait 5 seconds and skip to next photo
      slideshowTimerRef.current = setTimeout(() => {
        if (selectedPhotoIndex < sortedImages.length - 1) {
          handleNextPhoto();
        } else {
          setIsPresentationMode(false);
        }
      }, 5000);
    }

    return () => {
      if (slideshowTimerRef.current) clearTimeout(slideshowTimerRef.current);
      if (presentationAudioRef.current) {
        presentationAudioRef.current.pause();
        presentationAudioRef.current = null;
      }
    };
  }, [isPresentationMode, selectedPhotoIndex, sortedImages, currentPhoto, comments]);

  // Slideshow Progress Bar Frame Loop
  useEffect(() => {
    if (!isPresentationMode || selectedPhotoIndex === null) {
      setSlideshowProgress(0);
      return;
    }

    const activePhoto = sortedImages[selectedPhotoIndex];
    if (!activePhoto) return;

    const activePhotoComments = comments.filter(c => c.fileId === activePhoto.id);
    const voiceComments = activePhotoComments.filter(c => c.audioUrl);
    voiceComments.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

    let totalDurationMs = 5000;
    if (voiceComments.length > 0) {
      const voiceTotalSeconds = voiceComments.reduce((acc, c) => acc + (c.audioDuration || 0), 0);
      totalDurationMs = (voiceTotalSeconds * 1000) + ((voiceComments.length - 1) * 1000) + 2500;
    }

    let frameId;
    let startTime = performance.now();
    setSlideshowProgress(0);

    const update = (now) => {
      const elapsed = now - startTime;
      const pct = Math.min((elapsed / totalDurationMs) * 100, 100);
      setSlideshowProgress(pct);
      if (elapsed < totalDurationMs) {
        frameId = requestAnimationFrame(update);
      }
    };

    frameId = requestAnimationFrame(update);

    return () => {
      cancelAnimationFrame(frameId);
    };
  }, [isPresentationMode, selectedPhotoIndex, comments, sortedImages]);

  // Check if we are running local mock database or active Firebase
  const connectionBadge = isFirebaseEnabled ? (
    <span style={{ fontSize: "11px", background: "rgba(16, 185, 129, 0.15)", color: "#10b981", padding: "4px 8px", borderRadius: "12px", fontWeight: "bold" }}>
      Firebase Realtime Live
    </span>
  ) : (
    <span style={{ fontSize: "11px", background: "rgba(245, 158, 11, 0.15)", color: "#f59e0b", padding: "4px 8px", borderRadius: "12px", fontWeight: "bold" }} title="Running with local device database storage fallback.">
      Local Demo Mode
    </span>
  );

  return (
    <div className="app-container">
      {/* Ambient background decoration blobs */}
      <div className="ambient-blob blob-1"></div>
      <div className="ambient-blob blob-2"></div>
      <div className="ambient-blob blob-3"></div>

      {/* HEADER */}
      <header>
        <div className="logo-container" onClick={() => { setRootFolderId(""); setCurrentFolderId(""); }} style={{ cursor: "pointer" }}>
          <Sparkles className="logo-icon" size={24} />
          <span className="logo-text">Drive Ultimate</span>
        </div>
        
        {rootFolderId && (
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            {connectionBadge}
            
            {isAdmin && (
              <button 
                className="admin-settings-btn" 
                onClick={() => setShowAdminPanel(true)}
                title="Admin Settings"
              >
                <Settings size={18} />
              </button>
            )}

            {currentUser ? (
              <div className="user-badge" onClick={handleLogout} title="Tap to sign out">
                <span>{currentUser} {isAdmin && "👑"}</span>
                <LogOut size={14} style={{ color: "var(--text-muted)" }} />
              </div>
            ) : (
              <button className="btn btn-secondary" style={{ padding: "6px 14px", borderRadius: "20px", fontSize: "13px" }} onClick={() => setShowAuthModal(true)}>
                🔑 Join / Sign In
              </button>
            )}
          </div>
        )}
      </header>

      {/* CORE SCREENS */}
      {!rootFolderId ? (
        // 1. HOME IMPORT SCREEN
        <div className="import-card glass-card animate-slide-up">
          <div className="import-icon-container">
            <ImageIcon size={28} />
          </div>
          <h1 className="import-title">Drive Ultimate</h1>
          <p className="import-subtitle">
            View, like, and add voice notes to Google Drive folders. Images are streamed directly from Google Drive—nothing is downloaded or stored on our servers.
          </p>

          <form onSubmit={handleImportGallery}>
            <div className="form-group">
              <label className="form-label">Google Drive Folder Link</label>
              <input
                type="text"
                className="input-field"
                placeholder="https://drive.google.com/drive/folders/..."
                value={gdriveInput}
                onChange={(e) => setGdriveInput(e.target.value)}
                required
              />
            </div>

            {error && (
              <div style={{ color: "var(--accent-pink)", fontSize: "14px", marginBottom: "16px", textAlign: "left" }}>
                {error}
              </div>
            )}

            <button type="submit" className="btn btn-primary" style={{ width: "100%" }}>
              Get Started
            </button>
          </form>

          <div style={{ marginTop: "24px", borderTop: "1px solid var(--border-muted)", paddingTop: "16px" }}>
            <span style={{ fontSize: "13px", color: "var(--text-muted)" }}>Want to try it out instantly?</span>
            <button 
              className="btn btn-secondary" 
              style={{ width: "100%", marginTop: "10px", fontSize: "13px", padding: "8px" }}
              onClick={() => {
                setGdriveInput("demo");
                setRootFolderId("demo");
                setCurrentFolderId("demo");
              }}
            >
              🚀 Launch with Demo Trip Photos
            </button>
          </div>
        </div>
      ) : (
        // 3. MAIN GALLERY VIEW
        <div className="animate-fade-in">
          {/* PREMIUM DASHBOARD HERO BANNER */}
          <div className="dashboard-hero glass-card animate-slide-up">
            <div className="hero-content">
              <div className="hero-breadcrumbs">
                <span onClick={() => { setRootFolderId(""); setCurrentFolderId(""); }} style={{ cursor: "pointer" }}>📁 Gallery</span>
                {currentFolderId !== rootFolderId && (
                  <>
                    <span className="breadcrumb-separator">/</span>
                    <span className="breadcrumb-active">Sub-Album</span>
                  </>
                )}
              </div>
              
              <h1 className="hero-title">
                {currentFolderId === rootFolderId ? "Family Gallery" : "Shared Sub-Album"}
              </h1>
              
              {/* Stats Grid */}
              <div className="stats-grid">
                <div className="stat-card">
                  <span className="stat-icon">🖼️</span>
                  <div className="stat-info">
                    <span className="stat-value">{images.length}</span>
                    <span className="stat-label">Photos</span>
                  </div>
                </div>
                {subfolders.length > 0 && (
                  <div className="stat-card">
                    <span className="stat-icon">📂</span>
                    <div className="stat-info">
                      <span className="stat-value">{subfolders.length}</span>
                      <span className="stat-label">Albums</span>
                    </div>
                  </div>
                )}
                <div className="stat-card">
                  <span className="stat-icon">❤️</span>
                  <div className="stat-info">
                    <span className="stat-value">{totalReactionsCount}</span>
                    <span className="stat-label">Reactions</span>
                  </div>
                </div>
                <div className="stat-card">
                  <span className="stat-icon">💬</span>
                  <div className="stat-info">
                    <span className="stat-value">{comments.length}</span>
                    <span className="stat-label">Comments</span>
                  </div>
                </div>
              </div>

              {/* Latest Activity Ticker */}
              {latestActivity && (
                <div className="activity-ticker">
                  <span className="ticker-badge">🔔 Latest Activity</span>
                  <span className="ticker-text">
                    <strong>{latestActivity.author}</strong> {latestActivity.detail} in this album
                  </span>
                </div>
              )}

              {/* Quick Actions */}
              <div className="hero-actions">
                <button 
                  className="btn btn-primary"
                  onClick={() => {
                    if (sortedImages.length > 0) {
                      setSelectedPhotoId(sortedImages[0].id);
                      setIsPresentationMode(true);
                    }
                  }}
                  disabled={sortedImages.length === 0}
                >
                  <Play size={16} fill="white" /> Play Slideshow
                </button>
                
                <button className="btn btn-secondary" onClick={handleShareGallery}>
                  <Share2 size={16} /> Share Gallery
                </button>

                {images.length > 0 && (
                  <div className="sort-dropdown-container">
                    <select 
                      value={sortBy} 
                      onChange={(e) => setSortBy(e.target.value)}
                      className="input-field sort-select"
                    >
                      <option value="name-asc">Alphabetical (A-Z)</option>
                      <option value="name-desc">Alphabetical (Z-A)</option>
                      <option value="likes-desc">Popular (Most Likes)</option>
                      <option value="comments-desc">Active (Most Comments)</option>
                    </select>
                  </div>
                )}
              </div>
            </div>

            {/* Cache-Reused Collage */}
            {collageImages.length > 0 && (
              <div className="hero-collage-container">
                <div className="hero-collage">
                  {collageImages.map((photo, index) => {
                    const currentRetry = retryCounts[photo.id] || 0;
                    const imageSrc = customUrls[photo.id] || getBustedUrl(photo.thumbnailLink, currentRetry);
                    return (
                      <div key={photo.id} className={`collage-item item-${index}`} onClick={() => setSelectedPhotoId(photo.id)}>
                        <img 
                          src={imageSrc} 
                          alt="" 
                          loading="lazy"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Photos Grid */}
          {loading ? (
            <div className="skeleton-grid">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div key={idx} className="skeleton-card">
                  <div className="skeleton-image shimmer"></div>
                  <div className="skeleton-meta">
                    <div className="skeleton-line title shimmer"></div>
                    <div className="skeleton-line stats shimmer"></div>
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="glass-card" style={{ padding: "40px", textAlign: "center" }}>
              <p style={{ color: "var(--accent-pink)", marginBottom: "20px" }}>{error}</p>
              <div style={{ background: "rgba(255,255,255,0.03)", padding: "16px", borderRadius: "8px", textAlign: "left", fontSize: "13px", color: "var(--text-secondary)" }}>
                <strong>How to share folder:</strong>
                <ol style={{ marginLeft: "20px", marginTop: "6px" }}>
                  <li>Go to Google Drive, right-click the folder.</li>
                  <li>Click <strong>Share</strong> &gt; <strong>Share</strong>.</li>
                  <li>Change General Access to <strong>"Anyone with the link can view"</strong>.</li>
                  <li>Copy link and paste here.</li>
                </ol>
              </div>
              <button className="btn btn-secondary" style={{ marginTop: "20px" }} onClick={() => { setRootFolderId(""); setCurrentFolderId(""); }}>
                Back
              </button>
            </div>
          ) : (
            <div>
              {/* Folder list for Sub-Albums */}
              {subfolders.length > 0 && (
                <div style={{ marginBottom: "32px", textAlign: "left" }}>
                  <h3 style={{ fontSize: "14px", color: "var(--text-secondary)", marginBottom: "16px", textTransform: "uppercase", letterSpacing: "1px", fontWeight: "700" }}>
                    📂 Albums / Folders
                  </h3>
                  <div className="gallery-grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))" }}>
                    {subfolders.map((folder) => (
                      <div 
                        key={folder.id} 
                        className="photo-card" 
                        style={{ aspectRatio: "auto", display: "flex", alignItems: "center", padding: "16px", gap: "14px" }}
                        onClick={() => {
                          setParentFolderId(currentFolderId);
                          setCurrentFolderId(folder.id);
                        }}
                      >
                        <div style={{ background: "var(--primary-glow)", color: "var(--primary-hover)", padding: "12px", borderRadius: "12px", display: "flex", alignItems: "center", justifyContent: "center" }}>
                          <Folder size={24} />
                        </div>
                        <div style={{ textAlign: "left", overflow: "hidden" }}>
                          <div style={{ fontWeight: "700", fontSize: "15px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", color: "var(--text-primary)" }}>
                            {folder.name}
                          </div>
                          <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>Tap to open album</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Back navigation button if we navigated into a subfolder */}
              {parentFolderId && (
                <div style={{ textAlign: "left", marginBottom: "24px" }}>
                  <button 
                    className="btn btn-secondary" 
                    style={{ display: "inline-flex", alignItems: "center", gap: "8px", borderRadius: "30px", padding: "8px 18px", fontSize: "14px" }}
                    onClick={() => {
                      setCurrentFolderId(parentFolderId);
                      setParentFolderId(""); // reset parent
                    }}
                  >
                    <ChevronLeft size={16} /> Back to Main Folders
                  </button>
                </div>
              )}

              {/* Image Grid */}
              {sortedImages.length > 0 && (
                <div style={{ textAlign: "left" }}>
                  {subfolders.length > 0 && (
                    <h3 style={{ fontSize: "14px", color: "var(--text-secondary)", marginBottom: "16px", textTransform: "uppercase", letterSpacing: "1px", fontWeight: "700" }}>
                      🖼️ Photos
                    </h3>
                  )}
                  <div className="gallery-grid">
                    {sortedImages.slice(0, visibleCount).map((photo) => {
                      const { totalCount: rxCount, grouped: rxGrouped } = getPhotoReactionsInfo(photo.id);
                      const photoComments = comments.filter(c => c.fileId === photo.id);
                      const isInteracted = rxCount > 0 || photoComments.length > 0;
                      
                      let tooltipText = "";
                      if (rxCount > 0) {
                        const items = Object.entries(rxGrouped).map(([type, users]) => {
                          return `${users.join(", ")}: ${REACTION_EMOJIS[type]}`;
                        });
                        tooltipText = `Interactions:\n${items.join("\n")}`;
                      }
                      
                      const isFailed = failedImageIds[photo.id];
                      const currentRetry = retryCounts[photo.id] || 0;
                      const imageSrc = customUrls[photo.id] || getBustedUrl(photo.thumbnailLink, currentRetry);

                      return (
                        <div 
                          key={photo.id} 
                          className={`photo-card ${isInteracted ? "has-interactions" : ""} ${isFailed ? "failed-card" : ""}`}
                          data-reactions-tooltip={tooltipText || undefined}
                          onClick={() => {
                            if (!isFailed) {
                              setSelectedPhotoId(photo.id);
                            }
                          }}
                        >
                          {isFailed ? (
                            <div className="broken-image-placeholder">
                              <ImageIcon className="broken-icon" size={24} />
                              <span className="broken-title">Load Error</span>
                              <span className="broken-filename">{photo.name}</span>
                              <div style={{ display: "flex", gap: "6px", width: "90%", justifyContent: "center", marginTop: "4px" }}>
                                <button 
                                  className="btn-retry"
                                  style={{ flex: 1, minHeight: "34px", padding: "4px 8px" }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleReloadImage(photo.id);
                                  }}
                                >
                                  🔄 Retry
                                </button>
                                <a 
                                  href={`https://drive.google.com/file/d/${photo.id}/view`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="btn-retry"
                                  style={{ width: "auto", minHeight: "34px", padding: "4px 8px", background: "rgba(255,255,255,0.03)", display: "flex", alignItems: "center", justifyContent: "center" }}
                                  onClick={(e) => e.stopPropagation()}
                                  title="Open on Google Drive to check permissions"
                                >
                                  <ExternalLink size={12} />
                                </a>
                              </div>
                            </div>
                          ) : (
                            <img 
                              src={imageSrc} 
                              alt={photo.name} 
                              loading="lazy" 
                              onError={() => {
                                setFailedImageIds(prev => ({
                                  ...prev,
                                  [photo.id]: true
                                }));
                              }}
                            />
                          )}
                          {!isFailed && (
                            <div className="photo-overlay">
                              <div className="photo-meta">
                                <span style={{ fontSize: "12px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "60%" }}>
                                  {photo.name}
                                </span>
                                <div className="photo-actions">
                                  {rxCount > 0 && (
                                    <span className="action-stat card-reactions-bar">
                                      <span className="card-reaction-emojis">
                                        {Object.keys(rxGrouped).map(type => (
                                          <span key={type} className="card-reaction-emoji">
                                            {REACTION_EMOJIS[type]}
                                          </span>
                                        ))}
                                      </span>
                                      {rxCount}
                                    </span>
                                  )}
                                  <span className="action-stat">
                                    <MessageSquare size={14} /> 
                                    {photoComments.length}
                                  </span>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {sortedImages.length > visibleCount && (
                    <div style={{ textAlign: "center", marginTop: "30px", marginBottom: "40px" }}>
                      <button 
                        className="btn btn-secondary" 
                        style={{ padding: "12px 30px", borderRadius: "30px", fontSize: "15px", fontWeight: "600", border: "1px solid var(--border-muted)", cursor: "pointer" }}
                        onClick={() => setVisibleCount(prev => prev + 24)}
                      >
                        🔄 Load More Photos ({sortedImages.length - visibleCount} remaining)
                      </button>
                    </div>
                  )}
                </div>
              )}

              {images.length === 0 && subfolders.length === 0 && (
                <div style={{ padding: "80px", textAlign: "center", color: "var(--text-secondary)" }}>
                  No photos or albums found in this folder.
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 4. LIGHTBOX DETAIL & DISCUSSION OVERLAY */}
      {selectedPhotoIndex !== null && currentPhoto && (() => {
        const { totalCount: rxCount, grouped: rxGrouped, userReaction } = getPhotoReactionsInfo(currentPhoto.id);
        
        return (
          <div className={`lightbox animate-fade-in ${isCinemaMode ? "cinema-mode" : ""}`}>
            {/* Slideshow Progress Bar */}
            {isPresentationMode && (
              <div className="slideshow-progress-container">
                <div className="slideshow-progress-bar" style={{ width: `${slideshowProgress}%` }} />
              </div>
            )}

            {/* Main image block */}
            <div className="lightbox-main">
              {/* Close Lightbox */}
              <button className="lightbox-close" onClick={() => { setSelectedPhotoId(null); setIsPresentationMode(false); setIsCinemaMode(false); }}>
                <X size={20} />
              </button>

              {/* Top-Right Control Toolbar */}
              <div style={{ position: "absolute", top: "16px", right: "16px", zIndex: 10, display: "flex", gap: "10px" }}>
                <button 
                  className="btn"
                  style={{ 
                    borderRadius: "30px",
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "8px 16px",
                    background: isPresentationMode ? "var(--accent-pink)" : "rgba(255,255,255,0.1)",
                    color: "white",
                    border: "none",
                    fontSize: "13px",
                    fontWeight: "600",
                    boxShadow: isPresentationMode ? "0 0 15px var(--accent-pink-glow)" : "none",
                    cursor: "pointer"
                  }}
                  onClick={() => setIsPresentationMode(!isPresentationMode)}
                >
                  <Play size={14} fill="white" />
                  {isPresentationMode ? "Stop Slideshow" : "Slideshow (Play Audio)"}
                </button>

                <button 
                  className="btn"
                  style={{ 
                    borderRadius: "30px",
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "8px 16px",
                    background: isCinemaMode ? "var(--primary)" : "rgba(255,255,255,0.1)",
                    color: "white",
                    border: "none",
                    fontSize: "13px",
                    fontWeight: "600",
                    boxShadow: isCinemaMode ? "0 0 15px var(--primary-glow)" : "none",
                    cursor: "pointer"
                  }}
                  onClick={() => setIsCinemaMode(!isCinemaMode)}
                >
                  {isCinemaMode ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                  {isCinemaMode ? "Show Sidebar" : "Cinema Mode"}
                </button>
              </div>

              {/* Presentation HUD overlay */}
              {isPresentationMode && (
                <div className="presentation-hud">
                  <span style={{ display: "inline-block", width: "8px", height: "8px", borderRadius: "50%", background: "var(--accent-pink)", animation: "pulseGlow 1s infinite" }}></span>
                  <span>
                    {playingVoiceCommentId 
                      ? `🎙️ Playing voice note...` 
                      : `Viewing slide (${selectedPhotoIndex + 1}/${sortedImages.length})`}
                  </span>
                </div>
              )}
              
              <div 
                className="lightbox-image-container"
                style={{ cursor: "ew-resize", width: "100%", height: "100%", display: "flex", justifyContent: "center", alignItems: "center" }}
                onTouchStart={handleTouchStart}
                onTouchEnd={handleTouchEnd}
              >
                {lightboxFailed ? (
                  <div className="broken-image-placeholder lightbox-broken" onClick={(e) => e.stopPropagation()}>
                    <ImageIcon className="broken-icon" size={48} />
                    <span className="broken-title">Image failed to load</span>
                    <p className="broken-description">
                      This might be due to Google Drive permissions or a temporary network issue. Try one of the options below to fix it:
                    </p>
                    
                    <div className="lightbox-fix-steps" style={{ width: "100%", textAlign: "left", marginBottom: "20px" }}>
                      <div className="fix-step" style={{ display: "flex", gap: "12px", background: "rgba(255,255,255,0.03)", padding: "12px", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.05)" }}>
                        <span className="step-num" style={{ background: "var(--primary)", color: "white", width: "24px", height: "24px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: "bold", fontSize: "12px", flexShrink: 0 }}>1</span>
                        <div style={{ flex: 1 }}>
                          <p style={{ fontSize: "13px", color: "var(--text-secondary)", lineHeight: "1.4" }}>
                            Open the file directly on Google Drive to check permissions or request access. Make sure the file/folder is set to <strong>"Anyone with the link can view"</strong>.
                          </p>
                          <a 
                            href={`https://drive.google.com/file/d/${currentPhoto.id}/view`} 
                            target="_blank" 
                            rel="noopener noreferrer" 
                            className="btn btn-secondary btn-fix-action"
                            style={{ marginTop: "10px", display: "inline-flex", alignItems: "center", gap: "6px", padding: "6px 14px", borderRadius: "20px", fontSize: "12px" }}
                          >
                            <ExternalLink size={14} /> Open in Google Drive
                          </a>
                        </div>
                      </div>

                      <div className="fix-step" style={{ display: "flex", gap: "12px", background: "rgba(255,255,255,0.03)", padding: "12px", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.05)", marginTop: "12px" }}>
                        <span className="step-num" style={{ background: "var(--accent-pink)", color: "white", width: "24px", height: "24px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: "bold", fontSize: "12px", flexShrink: 0 }}>2</span>
                        <div style={{ flex: 1 }}>
                          <p style={{ fontSize: "13px", color: "var(--text-secondary)", lineHeight: "1.4", marginBottom: "8px" }}>
                            Or override this image with a direct custom image URL:
                          </p>
                          <div style={{ display: "flex", gap: "8px" }}>
                            <input 
                              type="text" 
                              placeholder="https://example.com/image.jpg" 
                              className="input-field"
                              id={`custom-url-${currentPhoto.id}`}
                              style={{ padding: "6px 12px", fontSize: "13px", height: "34px", background: "rgba(0,0,0,0.2)", borderRadius: "6px" }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  const val = e.target.value.trim();
                                  if (val) handleSetCustomUrl(currentPhoto.id, val);
                                }
                              }}
                            />
                            <button 
                              className="btn btn-primary" 
                              style={{ padding: "0 14px", height: "34px", fontSize: "12px", borderRadius: "6px" }}
                              onClick={() => {
                                const input = document.getElementById(`custom-url-${currentPhoto.id}`);
                                const val = input ? input.value.trim() : "";
                                if (val) handleSetCustomUrl(currentPhoto.id, val);
                              }}
                            >
                              Apply
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div style={{ display: "flex", gap: "12px", width: "100%", justifyContent: "center" }}>
                      <button 
                        className="btn btn-primary btn-retry"
                        onClick={() => {
                          setLightboxRetryCount(prev => prev + 1);
                          setLightboxFailed(false);
                        }}
                      >
                        🔄 Force Reload
                      </button>
                    </div>
                  </div>
                ) : (
                  <img 
                    src={customUrls[currentPhoto.id] || getBustedUrl(currentPhoto.webContentLink, lightboxRetryCount)} 
                    alt={currentPhoto.name} 
                    onError={() => setLightboxFailed(true)}
                  />
                )}
              </div>

              <div className="lightbox-nav">
                <button 
                  className="lightbox-nav-btn" 
                  onClick={handlePrevPhoto} 
                  disabled={selectedPhotoIndex === 0}
                  style={{ opacity: selectedPhotoIndex === 0 ? 0.3 : 1 }}
                >
                  <ArrowLeft size={20} />
                </button>
                <button 
                  className="lightbox-nav-btn" 
                  onClick={handleNextPhoto}
                  disabled={selectedPhotoIndex === sortedImages.length - 1}
                  style={{ opacity: selectedPhotoIndex === sortedImages.length - 1 ? 0.3 : 1 }}
                >
                  <ArrowRight size={20} />
                </button>
              </div>
            </div>

            {/* Discussion Sidebar */}
            <div className="lightbox-sidebar">
              <div className="sidebar-header">
                <div>
                  <h3 style={{ fontSize: "15px", fontWeight: "700" }}>{currentPhoto.name}</h3>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                    Reactions: {rxCount} • Comments: {currentPhotoComments.length}
                  </span>
                </div>
                
                <div className="sidebar-actions">
                  <div className="reaction-picker-container">
                    <button 
                      className={`like-btn ${userReaction ? "active" : ""}`}
                      onClick={() => {
                        if (userReaction) {
                          handleToggleReaction(currentPhoto.id, userReaction);
                        } else {
                          handleToggleReaction(currentPhoto.id, "love");
                        }
                      }}
                      onMouseEnter={() => setShowReactionPanelPhotoId(currentPhoto.id)}
                      onMouseLeave={() => setShowReactionPanelPhotoId(null)}
                    >
                      {userReaction ? (
                        <>
                          <span style={{ fontSize: "16px" }}>{REACTION_EMOJIS[userReaction]}</span>
                          <span style={{ textTransform: "capitalize" }}>{userReaction}</span>
                        </>
                      ) : (
                        <>
                          <Heart size={20} />
                          <span>React</span>
                        </>
                      )}
                    </button>
                    
                    {/* Hover Reaction panel */}
                    <div 
                      className={`reaction-emojis-panel ${showReactionPanelPhotoId === currentPhoto.id ? "active" : ""}`}
                      onMouseEnter={() => setShowReactionPanelPhotoId(currentPhoto.id)}
                      onMouseLeave={() => setShowReactionPanelPhotoId(null)}
                    >
                      {Object.entries(REACTION_EMOJIS).map(([type, emoji]) => (
                        <button 
                          key={type} 
                          className={`reaction-emoji-btn ${userReaction === type ? "active" : ""}`}
                          onClick={() => handleToggleReaction(currentPhoto.id, type)}
                          title={type}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Aggregated reactions list details (Shared visibility) */}
              {rxCount > 0 && (
                <div className="reactions-sidebar-display">
                  <span className="reactions-list-title">Family Reactions</span>
                  <div className="reactions-list-items">
                    {Object.entries(rxGrouped).map(([type, users]) => (
                      <span 
                        key={type} 
                        className={`reaction-pill ${userReaction === type ? "user-has-reacted" : ""}`}
                        title={`${users.join(", ")} reacted with ${type}`}
                      >
                        <span className="reaction-pill-emoji">{REACTION_EMOJIS[type]}</span>
                        <span className="reaction-pill-names">{users.join(", ")}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Real-time Comments Scroller */}
              <div className="comments-container">
                {currentPhotoComments.length === 0 ? (
                  <div style={{ textAlign: "center", padding: "40px 20px", color: "var(--text-muted)", fontSize: "14px" }}>
                    No comments yet. Write a message or record a voice note to start the conversation!
                  </div>
                ) : (
                  currentPhotoComments.map((comment) => {
                    const isPlayingThisVoice = comment.commentId === playingVoiceCommentId;
                    
                    return (
                      <div 
                        key={comment.commentId} 
                        className={`comment-bubble ${comment.authorName === currentUser ? "admin-comment" : ""} ${isPlayingThisVoice ? "playing-audio" : ""}`}
                        style={{ alignSelf: comment.authorName === currentUser ? "flex-end" : "flex-start", borderRadius: comment.authorName === currentUser ? "18px 18px 4px 18px" : "18px 18px 18px 4px" }}
                      >
                        <div className="comment-author">
                          {comment.authorName}
                        </div>
                        
                        {comment.audioUrl ? (
                          <VoicePlayer audioUrl={comment.audioUrl} duration={comment.audioDuration} />
                        ) : (
                          <div className="comment-content-wrapper">
                            {comment.textContent && <p className="comment-text">{comment.textContent}</p>}
                            {comment.gifUrl && (
                              <div className="comment-gif-container">
                                <img src={comment.gifUrl} alt="GIF Comment" className="comment-gif" />
                              </div>
                            )}
                          </div>
                        )}

                        <div className="comment-meta">
                          <span>
                            {new Date(comment.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          {isAdmin && (
                            <button 
                              className="delete-comment-btn" 
                              onClick={() => handleDeleteComment(comment.commentId)}
                              title="Delete message"
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={commentsEndRef} />
              </div>

              {/* Comment Inputs */}
              <div className="comment-input-area" style={{ position: "relative" }}>
                {/* GIF picker overlay panel */}
                {showGifPicker && (
                  <div className="gif-picker-panel glass-card">
                    <div className="gif-picker-header">
                      <input 
                        type="text" 
                        className="input-field gif-search-input" 
                        placeholder="Search Giphy..." 
                        value={gifSearchQuery}
                        onChange={(e) => setGifSearchQuery(e.target.value)}
                        style={{ padding: "6px 12px", fontSize: "13px" }}
                      />
                      <button type="button" className="gif-close-btn" onClick={() => setShowGifPicker(false)}>
                        <X size={14} />
                      </button>
                    </div>
                    
                    <div className="gif-categories">
                      {Object.keys(CURATED_GIFS).map(cat => (
                        <button 
                          type="button"
                          key={cat} 
                          className={`gif-cat-tab ${gifCategory === cat && !gifSearchQuery ? "active" : ""}`}
                          onClick={() => { setGifCategory(cat); setGifSearchQuery(""); }}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                    
                    <div className="gif-grid">
                      {gifResults.map((gifUrl, idx) => (
                        <div 
                          key={idx} 
                          className="gif-item" 
                          onClick={() => handleSendGifComment(gifUrl)}
                        >
                          <img src={gifUrl} alt="GIF" loading="lazy" />
                        </div>
                      ))}
                      {gifResults.length === 0 && (
                        <div style={{ gridColumn: "span 3", padding: "20px", color: "var(--text-muted)", fontSize: "12px", textAlign: "center" }}>
                          No GIFs found.
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <form onSubmit={handleAddComment} className="input-row">
                  <input
                    type="text"
                    className="comment-textarea"
                    placeholder="Write a message..."
                    value={commentInput}
                    onChange={(e) => setCommentInput(e.target.value)}
                    disabled={isUploadingVoice || isPresentationMode}
                    style={{ fontSize: "15px" }}
                  />
                  
                  <button 
                    type="button" 
                    className="circle-btn gif-btn" 
                    onClick={() => setShowGifPicker(!showGifPicker)}
                    disabled={isUploadingVoice || isPresentationMode}
                    title="Attach GIF"
                    style={{ display: "flex", alignItems: "center", justifyContent: "center" }}
                  >
                    <Smile size={18} />
                  </button>
                  
                  <VoiceRecorder onRecordingComplete={handleAddVoiceComment} />
                  
                  <button type="submit" className="circle-btn send-btn" disabled={!commentInput.trim() || isUploadingVoice || isPresentationMode} title="Send message">
                    <Send size={16} />
                  </button>
                </form>
                <div style={{ fontSize: "12px", color: "var(--text-secondary)", textAlign: "center", marginTop: "4px", opacity: 0.8 }}>
                  🎤 Tap the mic to record voice • 😃 Tap Smile for GIFs
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Admin Panel Dialog overlay */}
      {showAdminPanel && (
        <AdminPanel 
          folderId={rootFolderId} 
          onClose={() => setShowAdminPanel(false)} 
        />
      )}

      {/* Authentication Modal overlay */}
      {showAuthModal && (
        <AuthModal
          folderId={rootFolderId}
          isAdminSetupRequired={isAdminSetupRequired}
          onAdminCreated={handleAdminCreated}
          onLogin={handleLogin}
          onClose={isAdminSetupRequired ? null : () => setShowAuthModal(false)}
        />
      )}

      {/* Universal Share Modal Dialog Overlay */}
      {showShareModal && (
        <div className="modal-overlay" onClick={() => setShowShareModal(false)}>
          <div className="modal-content glass-card animate-scale-up" onClick={(e) => e.stopPropagation()}>
            <button className="lightbox-close" style={{ top: "12px", right: "12px", left: "auto" }} onClick={() => setShowShareModal(false)}>
              <X size={16} />
            </button>
            <h3 style={{ fontSize: "18px", fontWeight: "700", marginBottom: "12px", display: "flex", alignItems: "center", gap: "8px" }}>
              <Share2 size={18} className="logo-icon" /> Share Gallery / Album
            </h3>
            <p style={{ fontSize: "13px", color: "var(--text-secondary)", marginBottom: "20px" }}>
              Copy the link or select a platform to share this shared album with family members.
            </p>
            
            <div className="share-modal-grid">
              <button 
                className="share-btn copy"
                onClick={() => {
                  navigator.clipboard.writeText(window.location.href);
                  setShareCopied(true);
                  setTimeout(() => setShareCopied(false), 2000);
                }}
              >
                {shareCopied ? <Check size={16} style={{ color: "#10b981" }} /> : <Copy size={16} />}
                <span>{shareCopied ? "Copied!" : "Copy Link"}</span>
              </button>
              
              <button 
                className="share-btn whatsapp"
                onClick={() => {
                  const txt = encodeURIComponent("Hey! Check out our family photos on Drive Ultimate: " + window.location.href);
                  window.open(`https://api.whatsapp.com/send?text=${txt}`, "_blank");
                }}
              >
                <span>💬 WhatsApp</span>
              </button>
              
              <button 
                className="share-btn messenger"
                onClick={() => {
                  const url = encodeURIComponent(window.location.href);
                  window.open(`https://www.facebook.com/dialog/send?app_id=184484190795&link=${url}&redirect_uri=${url}`, "_blank");
                }}
              >
                <span>⚡ Messenger</span>
              </button>
              
              <button 
                className="share-btn facebook"
                onClick={() => {
                  const url = encodeURIComponent(window.location.href);
                  window.open(`https://www.facebook.com/sharer/sharer.php?u=${url}`, "_blank");
                }}
              >
                <span>👥 Facebook</span>
              </button>
              
              <button 
                className="share-btn sms"
                style={{ gridColumn: "span 2" }}
                onClick={() => {
                  const txt = encodeURIComponent("Hey! Check out our family photos on Drive Ultimate: " + window.location.href);
                  window.open(`sms:?&body=${txt}`);
                }}
              >
                <span>📱 Text Message (SMS)</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
