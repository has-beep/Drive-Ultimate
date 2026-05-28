import { db, storage, isFirebaseEnabled } from "../firebase";
import { 
  doc, setDoc, getDoc, collection, addDoc, query, where, orderBy, onSnapshot, updateDoc, arrayUnion, arrayRemove, deleteDoc, getDocs 
} from "firebase/firestore";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";

// ==========================================
// IndexedDB Setup for Offline Mock Voice Notes
// ==========================================
const initMockDB = () => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("FamilySocialGalleryMockDB", 1);
    request.onupgradeneeded = (e) => {
      const dbInstance = e.target.result;
      if (!dbInstance.objectStoreNames.contains("voice_notes")) {
        dbInstance.createObjectStore("voice_notes", { keyPath: "id" });
      }
    };
    request.onsuccess = (e) => resolve(e.target.result);
    request.onerror = (e) => reject(e.target.error);
  });
};

const saveMockVoiceNote = async (id, blob) => {
  const database = await initMockDB();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction("voice_notes", "readwrite");
    const store = transaction.objectStore("voice_notes");
    const request = store.put({ id, blob });
    request.onsuccess = () => resolve(URL.createObjectURL(blob));
    request.onerror = (e) => reject(e.target.error);
  });
};

const getMockVoiceNote = async (id) => {
  const database = await initMockDB();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction("voice_notes", "readonly");
    const store = transaction.objectStore("voice_notes");
    const request = store.get(id);
    request.onsuccess = () => {
      if (request.result) {
        resolve(URL.createObjectURL(request.result.blob));
      } else {
        resolve(null);
      }
    };
    request.onerror = (e) => reject(e.target.error);
  });
};

// ==========================================
// Helper functions for mock Local Storage
// ==========================================
const getLocalStorageData = (key, defaultValue = []) => {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : defaultValue;
  } catch (e) {
    return defaultValue;
  }
};

const setLocalStorageData = (key, data) => {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch (e) {
    console.error("Local storage write error:", e);
  }
};

// ==========================================
// Unified Social Database Service API
// ==========================================
export const dbService = {
  // 1. Galleries Metadata
  saveGallery: async (folderId, adminName, adminPassword) => {
    if (isFirebaseEnabled) {
      await setDoc(doc(db, "galleries", folderId), {
        folderId,
        adminName,
        adminPassword, // Note: In production we would hash this, keeping it simple for family project
        createdAt: new Date().toISOString()
      });
    } else {
      const galleries = getLocalStorageData("mock_galleries", {});
      galleries[folderId] = { folderId, adminName, adminPassword, createdAt: new Date().toISOString() };
      setLocalStorageData("mock_galleries", galleries);
    }
  },

  getGallery: async (folderId) => {
    if (isFirebaseEnabled) {
      const snap = await getDoc(doc(db, "galleries", folderId));
      return snap.exists() ? snap.data() : null;
    } else {
      const galleries = getLocalStorageData("mock_galleries", {});
      return galleries[folderId] || null;
    }
  },

  // 2. Profile and User Management
  createUserProfile: async (folderId, username, password = null) => {
    if (isFirebaseEnabled) {
      const userRef = doc(db, "galleries", folderId, "users", username);
      await setDoc(userRef, {
        username,
        password, // Optional password, null if passwordless
        createdAt: new Date().toISOString()
      });
    } else {
      const key = `mock_users_${folderId}`;
      const users = getLocalStorageData(key, {});
      users[username] = { username, password, createdAt: new Date().toISOString() };
      setLocalStorageData(key, users);
    }
  },

  getUserProfile: async (folderId, username) => {
    if (isFirebaseEnabled) {
      const userRef = doc(db, "galleries", folderId, "users", username);
      const snap = await getDoc(userRef);
      return snap.exists() ? snap.data() : null;
    } else {
      const key = `mock_users_${folderId}`;
      const users = getLocalStorageData(key, {});
      return users[username] || null;
    }
  },

  getUserProfiles: async (folderId) => {
    if (isFirebaseEnabled) {
      const colRef = collection(db, "galleries", folderId, "users");
      const snap = await getDocs(colRef);
      return snap.docs.map(doc => doc.data());
    } else {
      const key = `mock_users_${folderId}`;
      const users = getLocalStorageData(key, {});
      return Object.values(users);
    }
  },

  deleteUserProfile: async (folderId, username) => {
    if (isFirebaseEnabled) {
      await deleteDoc(doc(db, "galleries", folderId, "users", username));
    } else {
      const key = `mock_users_${folderId}`;
      const users = getLocalStorageData(key, {});
      delete users[username];
      setLocalStorageData(key, users);
    }
  },

  // 3. Likes System
  toggleLike: async (folderId, fileId, username) => {
    const likeDocId = `${folderId}_${fileId}`;
    if (isFirebaseEnabled) {
      const docRef = doc(db, "likes", likeDocId);
      const snap = await getDoc(docRef);
      
      if (snap.exists()) {
        const users = snap.data().users || [];
        if (users.includes(username)) {
          await updateDoc(docRef, { users: arrayRemove(username) });
        } else {
          await updateDoc(docRef, { users: arrayUnion(username) });
        }
      } else {
        await setDoc(docRef, {
          folderId,
          fileId,
          users: [username]
        });
      }
    } else {
      const likes = getLocalStorageData(`mock_likes_${folderId}`, {});
      const currentUsers = likes[fileId] || [];
      if (currentUsers.includes(username)) {
        likes[fileId] = currentUsers.filter(u => u !== username);
      } else {
        likes[fileId] = [...currentUsers, username];
      }
      setLocalStorageData(`mock_likes_${folderId}`, likes);
      window.dispatchEvent(new Event("storage_update"));
    }
  },

  getLikes: async (folderId) => {
    if (isFirebaseEnabled) {
      const colRef = collection(db, "likes");
      const q = query(colRef, where("folderId", "==", folderId));
      const snap = await getDocs(q);
      const likesMap = {};
      snap.forEach(doc => {
        const data = doc.data();
        likesMap[data.fileId] = data.users || [];
      });
      return likesMap;
    } else {
      return getLocalStorageData(`mock_likes_${folderId}`, {});
    }
  },

  // Real-time listener for Likes
  subscribeLikes: (folderId, callback) => {
    if (isFirebaseEnabled) {
      const colRef = collection(db, "likes");
      const q = query(colRef, where("folderId", "==", folderId));
      return onSnapshot(q, (snap) => {
        const likesMap = {};
        snap.forEach(doc => {
          const data = doc.data();
          likesMap[data.fileId] = data.users || [];
        });
        callback(likesMap);
      });
    } else {
      const handler = () => {
        const likesMap = getLocalStorageData(`mock_likes_${folderId}`, {});
        callback(likesMap);
      };
      window.addEventListener("storage_update", handler);
      handler();
      return () => window.removeEventListener("storage_update", handler);
    }
  },

  // 3b. Emoji Reactions System
  toggleReaction: async (folderId, fileId, username, reactionType) => {
    const docId = `${folderId}_${fileId}`;
    if (isFirebaseEnabled) {
      const docRef = doc(db, "reactions", docId);
      const snap = await getDoc(docRef);
      
      if (snap.exists()) {
        const reactions = snap.data().reactions || {};
        if (reactions[username] === reactionType) {
          const updatedReactions = { ...reactions };
          delete updatedReactions[username];
          await updateDoc(docRef, { reactions: updatedReactions });
        } else {
          await updateDoc(docRef, { [`reactions.${username}`]: reactionType });
        }
      } else {
        await setDoc(docRef, {
          folderId,
          fileId,
          reactions: {
            [username]: reactionType
          }
        });
      }
    } else {
      const reactions = getLocalStorageData(`mock_reactions_${folderId}`, {});
      const photoReactions = reactions[fileId] || {};
      if (photoReactions[username] === reactionType) {
        delete photoReactions[username];
      } else {
        photoReactions[username] = reactionType;
      }
      reactions[fileId] = photoReactions;
      setLocalStorageData(`mock_reactions_${folderId}`, reactions);
      window.dispatchEvent(new Event("storage_update"));
    }
  },

  subscribeReactions: (folderId, callback) => {
    if (isFirebaseEnabled) {
      const colRef = collection(db, "reactions");
      const q = query(colRef, where("folderId", "==", folderId));
      return onSnapshot(q, (snap) => {
        const reactionsMap = {};
        snap.forEach(doc => {
          const data = doc.data();
          reactionsMap[data.fileId] = data.reactions || {};
        });
        callback(reactionsMap);
      });
    } else {
      const handler = () => {
        const reactionsMap = getLocalStorageData(`mock_reactions_${folderId}`, {});
        callback(reactionsMap);
      };
      window.addEventListener("storage_update", handler);
      handler();
      return () => window.removeEventListener("storage_update", handler);
    }
  },

  // 4. Comments & Voice Notes
  uploadVoiceNote: async (folderId, fileId, audioBlob) => {
    const filename = `${folderId}_${fileId}_${Date.now()}.webm`;
    if (isFirebaseEnabled) {
      const storageRef = ref(storage, `voice_notes/${folderId}/${fileId}/${filename}`);
      const snapshot = await uploadBytes(storageRef, audioBlob);
      return await getDownloadURL(snapshot.ref);
    } else {
      const localId = `mock_voice_${filename}`;
      return await saveMockVoiceNote(localId, audioBlob);
    }
  },

  addComment: async (folderId, fileId, commentData) => {
    const comment = {
      folderId,
      fileId,
      authorName: commentData.authorName,
      textContent: commentData.textContent || "",
      audioUrl: commentData.audioUrl || "",
      audioDuration: commentData.audioDuration || null,
      gifUrl: commentData.gifUrl || "",
      timestamp: new Date().toISOString()
    };

    if (isFirebaseEnabled) {
      const colRef = collection(db, "comments");
      await addDoc(colRef, comment);
    } else {
      const comments = getLocalStorageData(`mock_comments_${folderId}`, []);
      const newComment = { ...comment, commentId: `comment_${Date.now()}` };
      comments.push(newComment);
      setLocalStorageData(`mock_comments_${folderId}`, comments);
      window.dispatchEvent(new Event("storage_update"));
    }
  },

  // Real-time listener for Comments
  subscribeComments: (folderId, callback) => {
    if (isFirebaseEnabled) {
      const colRef = collection(db, "comments");
      // Query without orderBy timestamp to avoid requiring composite indexes
      const q = query(colRef, where("folderId", "==", folderId));
      return onSnapshot(q, (snap) => {
        const comments = [];
        snap.forEach(doc => {
          comments.push({ ...doc.data(), commentId: doc.id });
        });
        // Sort in JavaScript to guarantee index-free operation
        comments.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
        callback(comments);
      });
    } else {
      const handler = () => {
        const comments = getLocalStorageData(`mock_comments_${folderId}`, []);
        callback(comments);
      };
      window.addEventListener("storage_update", handler);
      handler();
      return () => window.removeEventListener("storage_update", handler);
    }
  },

  deleteComment: async (commentId, folderId) => {
    if (isFirebaseEnabled) {
      await deleteDoc(doc(db, "comments", commentId));
    } else {
      const comments = getLocalStorageData(`mock_comments_${folderId}`, []);
      const filtered = comments.filter(c => c.commentId !== commentId);
      setLocalStorageData(`mock_comments_${folderId}`, filtered);
      window.dispatchEvent(new Event("storage_update"));
    }
  }
};
