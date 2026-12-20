import { describe, it, expect, beforeEach, vi } from "vitest";
import { must } from '@/__tests__/must'
import { mount, flushPromises } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createRouter, createWebHistory } from 'vue-router';
import DashboardView from "../DashboardView.vue";
import BookingDetailsModal from "../../components/BookingDetailsModal.vue";
import api from "@/lib/api";
import type { BookingView } from "@/types";

vi.mock("@/lib/api", () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

// Create mock router
const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      component: DashboardView
    }
  ]
});

// Mock the store
const createMockStore = () => ({
  bookings: [] as BookingView[],
  totalBookings: 0,
  todayBookings: 0,
  upcomingBookings: 0,
  isLoading: false,
  error: null,
  fetchDashboardStats: vi.fn().mockResolvedValue(undefined),
  fetchUpcomingBookings: vi.fn().mockResolvedValue(undefined),
});

let mockStore = createMockStore();

// Mock the store module with the correct path
vi.mock("@/features/admin/stores/bookings", () => ({
  useBookingStore: () => mockStore
}));

describe("DashboardView", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    mockStore = createMockStore();
    vi.clearAllMocks();
    vi.mocked(api.get).mockResolvedValue({ data: "" });
  });

  const mountComponent = async () => {
    const wrapper = mount(DashboardView, {
      global: {
        plugins: [router],
        stubs: {
          RouterLink: true
        }
      }
    });
    await flushPromises();
    return wrapper;
  };

  it("should render statistics cards", async () => {
    const wrapper = await mountComponent();

    // Test statistics section exists
    const statsSection = wrapper.find('[data-test="statistics-cards"]');
    expect(statsSection.exists()).toBe(true);

    // Test individual stat cards
    expect(wrapper.find('[data-test="total-bookings"]').exists()).toBe(true);
    expect(wrapper.find('[data-test="today-bookings"]').exists()).toBe(true);
    expect(wrapper.find('[data-test="upcoming-bookings"]').exists()).toBe(true);
  });

  it("should display bookings table", async () => {
    // Add mock bookings data so the table is rendered
    mockStore.bookings = [
      {
        id: "1",
        customerName: "John Doe",
        employeeName: "Jane Smith",
        serviceName: "Haircut",
        startTime: "2023-12-01T10:00:00Z",
        status: "CONFIRMED"
      }
    ];

    const wrapper = await mountComponent();

    // Test bookings table exists
    const bookingsTable = wrapper.find('[data-test="bookings-table"]');
    expect(bookingsTable.exists()).toBe(true);

    // Test table headers
    const headers = wrapper.findAll("th");
    expect(headers.length).toBeGreaterThan(0);
    expect(headers.some((header) => header.text().includes("Kunde"))).toBe(
      true,
    );
    expect(headers.some((header) => header.text().includes("Tjeneste"))).toBe(
      true,
    );
    expect(headers.some((header) => header.text().includes("Dato"))).toBe(true);
  });

  it("should load dashboard data on mount", async () => {
    await mountComponent();
    await flushPromises();

    // Verify store actions were called
    expect(mockStore.fetchDashboardStats).toHaveBeenCalledTimes(1);
  });

  it("should show loading state while fetching data", async () => {
    // Set loading state before mounting
    mockStore.isLoading = true;
    const wrapper = await mountComponent();

    // Test loading state is shown
    const loadingState = wrapper.find('[data-test="loading-state"]');
    expect(loadingState.exists()).toBe(true);
    expect(loadingState.text()).toContain("Laster bestillinger");

    mockStore.isLoading = false;
  });

  it("should display refresh button", async () => {
    const wrapper = await mountComponent();

    // Test refresh button exists
    const refreshButton = wrapper.find('[data-test="refresh-button"]');
    expect(refreshButton.exists()).toBe(true);
    expect(refreshButton.text()).toBe("Oppdater");
  });

  it("should handle refresh click", async () => {
    const wrapper = await mountComponent();
    
    // Clear mock calls from mounting
    mockStore.fetchDashboardStats.mockClear();

    // Click refresh button
    const refreshButton = wrapper.find('[data-test="refresh-button"]');
    await refreshButton.trigger("click");
    await flushPromises();

    // Verify store action was called with forceRefresh=true
    expect(mockStore.fetchDashboardStats).toHaveBeenCalledWith(true);
    expect(mockStore.fetchDashboardStats).toHaveBeenCalledTimes(1);
  });

  const booking = (overrides: Partial<BookingView> = {}): BookingView => ({
    id: "1",
    customerName: "Kari Nordmann",
    employeeName: "Ola Frisør",
    serviceName: "Standard Klipp",
    startTime: "2024-06-01T10:00:00Z",
    status: "CONFIRMED",
    ...overrides,
  });

  it("navigates to bookings and orders", async () => {
    const push = vi.spyOn(router, "push").mockResolvedValue(undefined);
    const wrapper = await mountComponent();

    const buttons = wrapper.findAll("button");
    await must(buttons.find((b) => b.text() === "Se alle bestillinger")).trigger("click");
    await must(buttons.find((b) => b.text() === "Se fullførte bestillinger")).trigger("click");

    expect(push).toHaveBeenNthCalledWith(1, { name: "admin-bookings" });
    expect(push).toHaveBeenNthCalledWith(2, { name: "admin-orders" });
    push.mockRestore();
  });

  it("shows the error state", async () => {
    (mockStore as { error: string | null }).error = "Kunne ikke hente bestillinger";
    const wrapper = await mountComponent();

    expect(wrapper.find('[data-test="error-state"]').text()).toBe("Kunne ikke hente bestillinger");
  });

  it("shows the empty state", async () => {
    const wrapper = await mountComponent();

    expect(wrapper.find('[data-test="empty-state"]').text()).toContain("Ingen bestillinger");
  });

  it("shows the statistics from the store", async () => {
    mockStore.totalBookings = 7;
    mockStore.todayBookings = 2;
    mockStore.upcomingBookings = 5;
    const wrapper = await mountComponent();

    expect(wrapper.find('[data-test="total-bookings"] p').text()).toBe("7");
    expect(wrapper.find('[data-test="today-bookings"] p').text()).toBe("2");
    expect(wrapper.find('[data-test="upcoming-bookings"] p').text()).toBe("5");
  });

  it("maps every booking status to a label and colour", async () => {
    mockStore.bookings = [
      booking({ id: "1", status: "CONFIRMED" }),
      booking({ id: "2", status: "pending" as BookingView["status"] }),
      booking({ id: "3", status: "CANCELLED" }),
      booking({ id: "4", status: "COMPLETED" }),
    ];
    const wrapper = await mountComponent();

    const badges = wrapper.findAll("tbody tr span");
    expect(badges.map((b) => b.text())).toEqual(["Bekreftet", "Venter", "Kansellert", "Ukjent"]);
    expect(badges[0].classes()).toContain("bg-green-100");
    expect(badges[1].classes()).toContain("bg-yellow-100");
    expect(badges[2].classes()).toContain("bg-red-100");
    expect(badges[3].classes()).toContain("bg-gray-100");
  });

  it("shows booking rows with formatted dates and a fallback for invalid dates", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mockStore.bookings = [booking(), booking({ id: "2", startTime: "not-a-date" })];
    const wrapper = await mountComponent();

    const rows = wrapper.findAll("tbody tr");
    expect(rows[0].text()).toContain("Kari Nordmann");
    expect(rows[0].findAll("td")[4].text()).toContain("2024");
    expect(rows[1].findAll("td")[4].text()).toBe("Dato ikke tilgjengelig");
    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it("opens and closes the booking details modal", async () => {
    mockStore.bookings = [booking()];
    const wrapper = await mountComponent();

    await wrapper.find('[data-test="view-button"]').trigger("click");
    await flushPromises();

    expect(wrapper.text()).toContain("Bestillingsdetaljer");
    expect(wrapper.findComponent(BookingDetailsModal).props("booking")).toEqual(booking());
    expect(api.get).toHaveBeenCalledWith("/payments/booking/1");

    await wrapper.find('button[aria-label="Lukk modal"]').trigger("click");

    expect(wrapper.text()).not.toContain("Bestillingsdetaljer");
    expect(wrapper.findComponent(BookingDetailsModal).props("booking")).toBeNull();
  });

  it("has a page h1 followed by h2 card and section titles", async () => {
    mockStore.bookings = [
      { id: "1", customerName: "Kari", employeeName: "Ola", serviceName: "Klipp", startTime: "2024-06-01T10:00:00Z", status: "PENDING" },
    ];
    const wrapper = await mountComponent();

    expect(wrapper.find("h1").text()).toBe("Kontrollpanel");
    expect(wrapper.findAll("h2").map((h) => h.text())).toEqual([
      "Totale bestillinger",
      "Dagens bestillinger",
      "Kommende bestillinger",
      "Nylige bestillinger",
    ]);
    expect(wrapper.find('[data-test="view-button"]').attributes("aria-label")).toBe("Vis bestilling for Kari");
  });
});
