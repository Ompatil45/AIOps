import { apiServices } from './api'
import { mockServices } from './mock'

export const isDemo = process.env.NEXT_PUBLIC_DATA_MODE !== 'api'
export const services = isDemo ? mockServices : apiServices

