// The Pebble print lab's page — see lib/pebbleLab.js for what it is for.
//
// Reads only what it needs: the model catalogue (for the Pebble) and who is
// signed in (saving is per account, as drafts are). Not the configurator's
// store, its rooms or its fabric libraries: the lab is one Pebble on a plain
// backdrop and the prints you bring.

import { createRoot } from 'react-dom/client'
import '../index.css'
import { loadPebbleManifest } from '../lib/pebble.js'
import { loadSession } from '../lib/auth.js'
import PebbleLab from './PebbleLab.jsx'

const root = createRoot(document.getElementById('root'))

async function boot() {
  loadSession()
  const n = await loadPebbleManifest()
  root.render(<PebbleLab ready={n > 0} />)
}

boot()
