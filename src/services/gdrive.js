// Google Drive URL Parser and Fetcher Service

const GOOGLE_API_KEY = import.meta.env.VITE_GOOGLE_API_KEY || "";

// Extract folder ID from common Google Drive link formats
export const parseFolderId = (url) => {
  if (!url) return null;
  
  // Custom mock trigger for easy testing/demo
  if (url === "demo" || url === "mock-trip" || !url.startsWith("http")) {
    return url;
  }
  
  try {
    const parsed = new URL(url);
    const pathParts = parsed.pathname.split("/");
    const foldersIndex = pathParts.indexOf("folders");
    if (foldersIndex !== -1 && pathParts[foldersIndex + 1]) {
      return pathParts[foldersIndex + 1];
    }
    
    // Check search params just in case (e.g. id=...)
    const idParam = parsed.searchParams.get("id");
    if (idParam) return idParam;
  } catch (e) {
    console.error("Invalid URL format:", e);
  }
  
  return null;
};

// Travel demo mockup images for instant zero-config testing
const DEMO_FILES = [
  {
    id: "demo_img_1",
    name: "Golden Gate Sunset.jpg",
    thumbnailLink: "https://images.unsplash.com/photo-1506012787146-f92b2d7d6d96?w=400&fit=crop&q=80",
    webContentLink: "https://images.unsplash.com/photo-1506012787146-f92b2d7d6d96?w=1200&fit=crop&q=80"
  },
  {
    id: "demo_img_2",
    name: "Mountain Hike Camp.jpg",
    thumbnailLink: "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?w=400&fit=crop&q=80",
    webContentLink: "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?w=1200&fit=crop&q=80"
  },
  {
    id: "demo_img_3",
    name: "Venice Canal Morning.jpg",
    thumbnailLink: "https://images.unsplash.com/photo-1522083165195-342750297f4e?w=400&fit=crop&q=80",
    webContentLink: "https://images.unsplash.com/photo-1522083165195-342750297f4e?w=1200&fit=crop&q=80"
  },
  {
    id: "demo_img_4",
    name: "Tokyo Neon Streets.jpg",
    thumbnailLink: "https://images.unsplash.com/photo-1503899036084-c55cdd92da26?w=400&fit=crop&q=80",
    webContentLink: "https://images.unsplash.com/photo-1503899036084-c55cdd92da26?w=1200&fit=crop&q=80"
  },
  {
    id: "demo_img_5",
    name: "Coastal Cliffs Drive.jpg",
    thumbnailLink: "https://images.unsplash.com/photo-1470770841072-f978cf4d019e?w=400&fit=crop&q=80",
    webContentLink: "https://images.unsplash.com/photo-1470770841072-f978cf4d019e?w=1200&fit=crop&q=80"
  },
  {
    id: "demo_img_6",
    name: "Desert Oasis Resort.jpg",
    thumbnailLink: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=400&fit=crop&q=80",
    webContentLink: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&fit=crop&q=80"
  }
];

export const fetchFolderImages = async (folderId) => {
  // If demo/mock, return mock photos
  if (folderId === "demo" || folderId === "mock-trip") {
    return DEMO_FILES;
  }

  // If we have a Google API Key, use the official endpoint
  if (GOOGLE_API_KEY) {
    try {
      const q = `'${folderId}' in parents and (mimeType contains 'image/' or mimeType = 'application/vnd.google-apps.folder') and trashed = false`;
      const fields = "files(id,name,mimeType,thumbnailLink,webContentLink)";
      const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=${encodeURIComponent(fields)}&key=${GOOGLE_API_KEY}`;
      
      const response = await fetch(url);
      if (!response.ok) {
        const err = await response.json();
        throw new Error(err.error?.message || "Failed to fetch files from GDrive");
      }
      
      const data = await response.json();
      if (!data.files || data.files.length === 0) {
        throw new Error("No images or folders found in this Google Drive location. Check permissions.");
      }
      
      return data.files.map(file => {
        const isFolder = file.mimeType === "application/vnd.google-apps.folder";
        
        return {
          id: file.id,
          name: file.name,
          isFolder,
          webContentLink: isFolder ? file.webContentLink : `https://lh3.googleusercontent.com/d/${file.id}=w1600`,
          thumbnailLink: isFolder ? "" : `https://lh3.googleusercontent.com/d/${file.id}=w400`
        };
      });
    } catch (error) {
      console.warn("Official GDrive API failed, trying dev proxy fallback:", error.message);
    }
  }

  // Fallback: Fetch via local dev proxy (/api/gdrive)
  try {
    const url = `/api/gdrive?folderId=${folderId}`;
    const response = await fetch(url);
    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.error || "Failed to fetch files from dev proxy");
    }
    const data = await response.json();
    return data.files;
  } catch (error) {
    console.error("GDrive dev proxy error:", error.message);
    throw new Error(
      "Could not load Google Drive folder. Make sure the folder is set to 'Anyone with the link can view'. If deployed to production, please configure VITE_GOOGLE_API_KEY."
    );
  }
};
