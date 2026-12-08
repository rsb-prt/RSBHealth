import { mount } from 'svelte';
import './app.css';
import App from './App.svelte';

// Pede ao navegador para não apagar os dados (importante no Safari do iPhone).
navigator.storage?.persist?.().catch(() => {});

export default mount(App, { target: document.getElementById('app')! });
