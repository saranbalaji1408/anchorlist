import { createRoot } from 'react-dom/client'
import { App } from './App'
import './style.css'

// No StrictMode: its double renders would double the render counts in the meters.
createRoot(document.getElementById('root')!).render(<App />)
