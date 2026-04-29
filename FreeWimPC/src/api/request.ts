/// <reference types="vite/client" />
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
    signal: options.signal,
  }

  try {
    const response = await fetch(fullUrl, config)

    if (!response.ok) {
      throw new ApiError(response.status, `HTTP ${response.status}`)
    }

    const data: ApiResponse<T> = await response.json()

    // 兼容直接返回数组的接口
    if (Array.isArray(data)) {
      return data as T
    }

    // 兼容 ret 字段的后端接口
    const code = (data as any).Code ?? (data as any).code ?? (data as any).ret
    const message = (data as any).Message ?? (data as any).message ?? (data as any).msg
    const responseData = (data as any).Response ?? (data as any).response ?? (data as any).data

    // 如果有 code 字段才检查，否则认为是成功
    if (code !== undefined && code !== 0) {
      throw new ApiError(code, message || '请求失败', responseData)
    }

    return (responseData ?? data) as T
  } catch (error) {
    if (error instanceof ApiError) {
      throw error
    }
    throw new ApiError(-1, (error as Error).message || '网络请求失败')
  }
}

export const api = {
  get<T>(url: string, params?: Record<string, string>, signal?: AbortSignal): Promise<T> {
    const searchParams = params
      ? '?' + new URLSearchParams(params).toString()
      : ''
    return request<T>(`${url}${searchParams}`, { method: 'GET', signal })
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
