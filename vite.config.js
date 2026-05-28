import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import https from 'https'

// Vite plugin to proxy Google Drive folder view and parse it without an API key
const gdriveProxyPlugin = () => ({
  name: 'gdrive-proxy-api',
  configureServer(server) {
    server.middlewares.use('/api/gdrive', (req, res, next) => {
      const url = new URL(req.url, `http://${req.headers.host}`);
      const folderId = url.searchParams.get('folderId');
      
      if (!folderId) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'folderId parameter is required' }));
        return;
      }

      const targetUrl = `https://drive.google.com/embeddedfolderview?id=${folderId}`;
      
      https.get(targetUrl, (apiRes) => {
        let data = '';
        apiRes.on('data', (chunk) => { data += chunk; });
        apiRes.on('end', () => {
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Access-Control-Allow-Origin', '*');
          
          try {
            const entryBlocks = data.split('<div class="flip-entry"');
            const files = [];
            
            for (let i = 1; i < entryBlocks.length; i++) {
              const block = entryBlocks[i];
              
              // Extract id
              const idMatch = block.match(/id="entry-([^"]+)"/);
              if (!idMatch) continue;
              const id = idMatch[1];
              
              // Extract href
              const hrefMatch = block.match(/href="([^"]+)"/);
              const href = hrefMatch ? hrefMatch[1].replace(/&amp;/g, '&') : '';
              
              // Extract title
              const titleMatch = block.match(/class="flip-entry-title">([^<]+)<\/div>/);
              const name = titleMatch ? titleMatch[1] : 'Unnamed file';
              
              const isFolder = href.includes('/folders/') || block.includes('Folder') || block.includes('drive-sprite-folder');
              
              files.push({
                id,
                name,
                isFolder,
                webContentLink: isFolder ? href : `https://lh3.googleusercontent.com/d/${id}=w1600`,
                thumbnailLink: isFolder ? "" : `https://lh3.googleusercontent.com/d/${id}=w400`
              });
            }
            
            res.end(JSON.stringify({ files }));
          } catch (e) {
            res.statusCode = 500;
            res.end(JSON.stringify({ error: e.message }));
          }
        });
      }).on('error', (err) => {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: err.message }));
      });
    });
  }
});

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), gdriveProxyPlugin()],
})
