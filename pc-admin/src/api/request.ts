import type { ApiResponse } from '@/types'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || ''

class ApiError extends Error {
  constructor(
    public code: number,
    message: string,
    public response?: unknown
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

async function request<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const fullUrl = `${API_BASE_URL}${url}`

  const defaultHeaders: HeadersInit = {
    'Content-Type': 'application/json',
  }

  const config: RequestInit = {
    ...options,
    headers: {
      ...defaultHeaders,
      ...options.headers,
    },
  }

  try {
    const response = await fetch(fullUrl, config)

    if (!response.ok) {
      throw new ApiError(response.status, `HTTP ${response.status}`)
    }

    const data: ApiResponse<T> = await response.json()

    if (data.Code !== 0) {
      throw new ApiError(data.Code, data.Message || '请求失败', data.Response)
    }

    return (data.Response || data) as T
  } catch (error) {
    if (error instanceof ApiError) {
      throw error
    }
    throw new ApiError(-1, (error as Error).message || '网络请求失败')
  }
}

export const api = {
  get<T>(url: string, params?: Record<string, string>): Promise<T> {
    const searchParams = params
      ? '?' + new URLSearchParams(params).toString()
      : ''
    return request<T>(`${url}${searchParams}`, { method: 'GET' })
  },

  post<T>(url: string, body?: unknown): Promise<T> {
    return request<T>(url, {
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
    })
  },

  put<T>(url: string, body?: unknown): Promise<T> {
    return request<T>(url, {
      method: 'PUT',
      body: body ? JSON.stringify(body) : undefined,
    })
  },

  delete<T>(url: string): Promise<T> {
    return request<T>(url, { method: 'DELETE' })
  },
}

export { ApiError }
