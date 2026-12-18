import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  build: {
    target: 'es2022',
    rolldownOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        car: resolve(__dirname, 'car.html'),
      },
    },
  },
});
