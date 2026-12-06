import { afterEach, beforeEach } from 'vitest'
import { createMemoryStorage, setStorage } from '../storage'

// Every test starts from an empty store and never leaks learned state.
beforeEach(() => setStorage(createMemoryStorage()))
afterEach(() => setStorage(null))
