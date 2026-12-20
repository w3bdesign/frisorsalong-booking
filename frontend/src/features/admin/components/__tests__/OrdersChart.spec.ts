import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import type { TooltipItem } from 'chart.js'
import OrdersChart from '../OrdersChart.vue'
import type { Order } from '@/types'

interface ChartConfig {
  type: string
  data: { labels: string[]; datasets: { label: string; data: number[] }[] }
  options: {
    scales: { y: { ticks: { callback: (value: number | string) => string } } }
    plugins: {
      title: { text: string }
      tooltip: { callbacks: { label: (item: TooltipItem<'bar'>) => string } }
    }
  }
}

const { ChartMock, destroy } = vi.hoisted(() => {
  const destroy = vi.fn()
  const ChartMock = vi.fn(function (this: { destroy: typeof destroy }) {
    this.destroy = destroy
  })
  return { ChartMock, destroy }
})

vi.mock('chart.js/auto', () => ({ Chart: ChartMock }))

const callArgs = (index: number) => ChartMock.mock.calls.at(index) as unknown as [unknown, ChartConfig]
const lastConfig = (): ChartConfig => callArgs(-1)[1]

const order = (id: string, employeeId: string, completedAt: string, totalAmount: string): Order =>
  ({
    id,
    completedAt,
    totalAmount,
    notes: '',
    booking: {
      employee: {
        id: employeeId,
        user: { firstName: employeeId === 'e1' ? 'Ola' : 'Kari', lastName: 'Nordmann' },
      },
    },
  }) as unknown as Order

const localIso = (hour: number) => new Date(2024, 5, 1, hour, 15).toISOString()

describe('OrdersChart', () => {
  const ctx = {} as CanvasRenderingContext2D

  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      ctx as unknown as ReturnType<HTMLCanvasElement['getContext']>,
    )
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('creates a bar chart with a generic title when there are no orders', () => {
    mount(OrdersChart, { props: { orders: [] } })

    expect(ChartMock).toHaveBeenCalledTimes(1)
    expect(callArgs(0)[0]).toBe(ctx)
    const config = lastConfig()
    expect(config.type).toBe('bar')
    expect(config.options.plugins.title.text).toBe('Omsetning per time')
    expect(config.data.labels).toHaveLength(24)
    expect(config.data.datasets[0].data.every((v) => v === 0)).toBe(true)
  })

  it('sums revenue per hour and names the employee when all orders are theirs', () => {
    mount(OrdersChart, {
      props: {
        orders: [
          order('o1', 'e1', localIso(10), '200.00'),
          order('o2', 'e1', localIso(10), '150.50'),
          order('o3', 'e1', localIso(14), '99'),
        ],
      },
    })

    const config = lastConfig()
    expect(config.options.plugins.title.text).toBe('Omsetning per time - Ola Nordmann')
    const data = config.data.datasets[0].data
    expect(data[config.data.labels.indexOf('10:00')]).toBeCloseTo(350.5)
    expect(data[config.data.labels.indexOf('14:00')]).toBe(99)
    expect(data[config.data.labels.indexOf('09:00')]).toBe(0)
  })

  it('uses the generic title when orders belong to several employees', () => {
    mount(OrdersChart, {
      props: {
        orders: [order('o1', 'e1', localIso(10), '200'), order('o2', 'e2', localIso(11), '100')],
      },
    })

    expect(lastConfig().options.plugins.title.text).toBe('Omsetning per time')
  })

  it('formats axis ticks and tooltips as NOK', () => {
    mount(OrdersChart, { props: { orders: [] } })
    const { options } = lastConfig()

    const tickFromNumber = options.scales.y.ticks.callback(1500)
    const tickFromString = options.scales.y.ticks.callback('1500')
    expect(tickFromNumber).toMatch(/1\s?500/)
    expect(tickFromNumber).toContain('kr')
    expect(tickFromString).toBe(tickFromNumber)

    const label = options.plugins.tooltip.callbacks.label
    expect(label({ raw: 250 } as TooltipItem<'bar'>)).toMatch(/250,00/)
    expect(label({ raw: 'x' } as unknown as TooltipItem<'bar'>)).toMatch(/0,00/)
  })

  it('destroys and recreates the chart when the orders change', async () => {
    const wrapper = mount(OrdersChart, { props: { orders: [] } })
    await wrapper.setProps({ orders: [order('o1', 'e2', localIso(9), '300')] })

    expect(destroy).toHaveBeenCalledTimes(1)
    expect(ChartMock).toHaveBeenCalledTimes(2)
    expect(lastConfig().options.plugins.title.text).toBe('Omsetning per time - Kari Nordmann')
  })

  it('does not create a chart when the canvas has no 2d context', () => {
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null)
    mount(OrdersChart, { props: { orders: [] } })

    expect(ChartMock).not.toHaveBeenCalled()
  })

  it('exposes the chart title as the canvas accessible name', () => {
    const wrapper = mount(OrdersChart, { props: { orders: [] } })

    const canvas = wrapper.find('canvas')
    expect(canvas.attributes('role')).toBe('img')
    expect(canvas.attributes('aria-label')).toBe('Omsetning per time')
  })
})
