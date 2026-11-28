import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

document.documentElement.classList.remove('dark')
document.documentElement.classList.add('light')

createRoot(document.getElementById('root')).render(
    <StrictMode>
        <App />
    </StrictMode>,
)







