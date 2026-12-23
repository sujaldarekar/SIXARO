import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  server: { fs: { allow: ['.', '../music'] } },
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
})
