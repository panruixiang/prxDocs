import { Router } from 'express'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import {
  queryNotes,
  getNoteDetail,
  getMeta,
  rebuildIndex,
  resolveAssetPath,
  saveNote
} from '../repository.js'

const require = createRequire(import.meta.url)
const pkg = require('../../package.json')

const router = Router()

const wrap = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next)
}

router.get('/health', (req, res) => {
  res.json({ ok: true, version: pkg.version })
})

router.get(
  '/meta',
  wrap(async (req, res) => {
    res.json(await getMeta())
  })
)

router.get(
  '/notes',
  wrap(async (req, res) => {
    res.json(await queryNotes(req.query))
  })
)

router.get(
  '/assets',
  wrap(async (req, res) => {
    const abs = resolveAssetPath(req.query.path)
    try {
      await fs.promises.access(abs, fs.constants.R_OK)
    } catch {
      throw Object.assign(new Error('资源不存在'), { status: 404 })
    }
    res.sendFile(abs)
  })
)

router.get(
  '/notes/detail',
  wrap(async (req, res) => {
    res.json(await getNoteDetail(req.query.path))
  })
)

router.put(
  '/notes',
  wrap(async (req, res) => {
    const { path, content } = req.body || {}
    res.json(await saveNote(path, content))
  })
)

router.post(
  '/index/rebuild',
  wrap(async (req, res) => {
    res.json(await rebuildIndex())
  })
)

export default router
