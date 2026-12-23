import axios from 'axios'
import toast from 'react-hot-toast'
const client = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 20000,
  withCredentials: true,
  headers: { 'X-DevTrace': '1' },
})
export async function api(url, method = 'get', data, signal) {
  try {
    return (await client.request({ url, method, data, signal })).data.data
  } catch (err) {
    if (axios.isCancel(err)) throw err
    const status = err.response?.status
    if (status === 401 && url !== '/auth/login') window.dispatchEvent(new Event('signed-out'))
    throw Object.assign(
      new Error(err.response?.data?.message || 'Cannot reach DevTrace. Check the API and try again.'),
      { status }
    )
  }
}
export async function action(task, done) {
  try {
    const result = await task()
    if (done) toast.success(done)
    return result ?? true
  } catch (e) {
    toast.error(e.message)
    return false
  }
}
