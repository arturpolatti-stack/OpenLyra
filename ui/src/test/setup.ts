import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'
import { MotionGlobalConfig } from 'framer-motion'

// Tests check behaviour, not animation. Exits still resolve asynchronously,
// so phase changes are awaited with findBy* queries.
MotionGlobalConfig.skipAnimations = true

afterEach(() => cleanup())
