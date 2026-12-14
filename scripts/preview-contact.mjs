process.env.DOTENV_CONFIG_PATH = '/dev/null'
process.env.DISABLE_WORKER = 'true'
process.env.NODE_ENV = 'development'
process.env.SALENEWS_PUBLIC_BASEURL = ''
const { buildApp } = await import('../server.js')
const app = await buildApp({
  contactPreview: true,
  storageEnabled: false,
  wallEnabled: false,
  databaseConfigured: false,
})
const origin = await app.listen({ host: '127.0.0.1', port: Number(process.env.PORT || 3000) })
console.log(origin + '/contact')
