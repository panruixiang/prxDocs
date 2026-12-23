import express from 'express'
import { PORT } from './config.js'
import { initIndex } from './repository.js'
import apiRouter from './routes/notes.js'

const app = express()

app.use(express.json({ limit: '5mb' }))
app.use('/api', apiRouter)

app.use((req, res) => {
  res.status(404).json({ ok: false, message: '接口不存在' })
})

// eslint-disable-next-line no-unused-vars
app.use((error, req, res, next) => {
  const status = error.status || 500
  if (status >= 500) console.error('[server]', error)
  res.status(status).json({ ok: false, message: error.message || '服务器内部错误' })
})

const startedAt = Date.now()
try {
  const index = await initIndex()
  console.log(`[server] 索引已同步：${index.noteCount} 篇，耗时 ${Date.now() - startedAt}ms`)
} catch (error) {
  console.error(`[server] 索引生成失败：${error.message}`)
}

app.listen(PORT, () => {
  console.log(`[server] 后端已启动：http://localhost:${PORT}`)
})
