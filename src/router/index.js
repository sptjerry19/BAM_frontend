import { createRouter, createWebHistory } from 'vue-router'
import { useAuth } from '../composables/useAuth'
import { useLocale } from '../composables/useLocale'

import UserApp from '../components/user/UserApp.vue'
import HomeView from '../components/user/HomeView.vue'
import MapView from '../components/user/MapView.vue'
import CourtDetailView from '../components/user/CourtDetailView.vue'
import BookingCheckoutView from '../components/user/BookingCheckoutView.vue'
import BookingsView from '../components/user/BookingsView.vue'
import BookingDetailView from '../components/user/BookingDetailView.vue'
import BookingCalendar from '../components/admin/BookingCalendar.vue'
import ShopView from '../components/user/ShopView.vue'
import ProductDetailView from '../components/user/ProductDetailView.vue'
import CartView from '../components/user/CartView.vue'
import CheckoutInfoView from '../components/user/CheckoutInfoView.vue'
import CheckoutConfirmView from '../components/user/CheckoutConfirmView.vue'
import EquipmentView from '../components/user/EquipmentView.vue'
import FavoritesView from '../components/user/FavoritesView.vue'
import ProfileView from '../components/user/ProfileView.vue'
import PortfolioView from '../components/user/PortfolioView.vue'
import MessagesView from '../components/user/MessagesView.vue'
import NotificationsView from '../components/user/NotificationsView.vue'
import SocialPostView from '../components/user/SocialPostView.vue'
import AccountSettingsView from '../components/user/AccountSettingsView.vue'
import NewsView from '../components/user/NewsView.vue'
import NewsDetailView from '../components/user/NewsDetailView.vue'
import RankingsView from '../components/user/RankingsView.vue'
import AthleteProfileView from '../components/user/AthleteProfileView.vue'
import TopProductsView from '../components/user/TopProductsView.vue'

import AdminApp from '../components/admin/AdminApp.vue'
import AdminDashboard from '../components/admin/AdminDashboard.vue'
import CourtsManager from '../components/admin/CourtsManager.vue'
import ProductsManager from '../components/admin/ProductsManager.vue'
import MembersManager from '../components/admin/MembersManager.vue'
import NewsManager from '../components/admin/NewsManager.vue'
import SocialReportsView from '../components/admin/SocialReportsView.vue'
import ContentStudioDashboard from '../components/admin/content-studio/ContentStudioDashboard.vue'

import LoginView from '../components/auth/LoginView.vue'
import RegisterView from '../components/auth/RegisterView.vue'
import ForgotPasswordView from '../components/auth/ForgotPasswordView.vue'
import ResetPasswordView from '../components/auth/ResetPasswordView.vue'
import OrdersView from '../components/user/OrdersView.vue'
import PaymentsManager from '../components/admin/PaymentsManager.vue'
import PaymentResultView from '../components/user/PaymentResultView.vue'
import OrderDetailView from '../components/user/OrderDetailView.vue'
import OrdersManager from '../components/admin/OrdersManager.vue'
import PromotionsManager from '../components/admin/PromotionsManager.vue'
import NotFoundView from '../components/common/NotFoundView.vue'
import TourAssetStudio from '../components/games/tour/TourAssetStudio.vue'
import CrLobbyView from '../components/games/cr/CrLobbyView.vue'
import CrRoomView from '../components/games/cr/CrRoomView.vue'

const routes = [
  {
    path: '/reset-password',
    name: 'reset-password',
    component: ResetPasswordView,
    meta: { title: 'Đặt lại mật khẩu' },
  },
  {
    path: '/login',
    name: 'login',
    component: LoginView,
    meta: { guestOnly: true, title: 'Đăng nhập', titleKey: 'titles.login' },
  },
  {
    path: '/register',
    name: 'register',
    component: RegisterView,
    meta: { guestOnly: true, title: 'Tạo tài khoản', titleKey: 'titles.register' },
  },
  {
    path: '/forgot-password',
    name: 'forgot-password',
    component: ForgotPasswordView,
    meta: { guestOnly: true, title: 'Quên mật khẩu', titleKey: 'titles.forgotPassword' },
  },

  {
    path: '/',
    component: UserApp,
    // Storefront is public — only child routes that hit auth APIs require login
    meta: { adminGoesToPanel: true },
    children: [
      {
        path: '',
        name: 'home',
        component: HomeView,
        meta: { fullBleed: true, title: 'Trang chủ', titleKey: 'titles.home' },
      },
      // Keep old /home URLs working
      { path: 'home', redirect: { name: 'home' } },
      {
        path: 'courts',
        name: 'courts',
        component: MapView,
        meta: { fullBleed: true, title: 'Đặt sân', titleKey: 'titles.courts' },
      },
      {
        path: 'courts/:id',
        name: 'court-detail',
        component: CourtDetailView,
        meta: { fullBleed: true, title: 'Chi tiết sân', titleKey: 'titles.courtDetail' },
      },
      {
        path: 'courts/:id/checkout',
        name: 'court-booking-checkout',
        component: BookingCheckoutView,
        meta: { requiresAuth: true, title: 'Thanh toán đặt sân', titleKey: 'titles.courtBookingCheckout' },
      },
      { path: 'shop', name: 'shop', component: ShopView, meta: { fullBleed: true, title: 'Cửa hàng', titleKey: 'titles.shop' } },
      {
        path: 'shop/:id',
        name: 'product-detail',
        component: ProductDetailView,
        meta: { fullBleed: true, title: 'Chi tiết sản phẩm', titleKey: 'titles.productDetail' },
      },
      { path: 'cart', name: 'cart', component: CartView, meta: { title: 'Giỏ hàng', titleKey: 'titles.cart' } },
      {
        path: 'checkout',
        name: 'checkout-info',
        component: CheckoutInfoView,
        meta: { title: 'Thông tin thanh toán', titleKey: 'titles.checkoutInfo' },
      },
      {
        path: 'checkout/confirm',
        name: 'checkout-confirm',
        component: CheckoutConfirmView,
        meta: { title: 'Xác nhận đơn hàng', titleKey: 'titles.checkoutConfirm' },
      },
      { path: 'favorites', name: 'favorites', component: FavoritesView, meta: { title: 'Yêu thích', titleKey: 'titles.favorites' } },
      { path: 'news', name: 'news', component: NewsView, meta: { title: 'Tin tức', titleKey: 'titles.news' } },
      {
        path: 'news/:id',
        name: 'news-detail',
        component: NewsDetailView,
        meta: { fullBleed: true, title: 'Chi tiết tin', titleKey: 'titles.newsDetail' },
      },
      {
        path: 'rankings',
        name: 'rankings',
        component: RankingsView,
        meta: { title: 'Bảng xếp hạng', titleKey: 'titles.rankings' },
      },
      {
        path: 'athletes/:id',
        name: 'athlete-profile',
        component: AthleteProfileView,
        meta: { fullBleed: true, title: 'Hồ sơ vận động viên', titleKey: 'titles.athleteProfile' },
      },
      {
        path: 'top-products',
        name: 'top-products',
        component: TopProductsView,
        meta: { title: 'Top 10 sản phẩm', titleKey: 'titles.topProducts' },
      },
      {
        path: 'equipment',
        name: 'equipment',
        component: EquipmentView,
        meta: { requiresAuth: true, title: 'Trang bị', titleKey: 'titles.equipment' },
      },
      {
        path: 'profile',
        name: 'profile',
        component: ProfileView,
        meta: { requiresAuth: true, fullBleed: true, title: 'Hồ sơ', titleKey: 'titles.profile' },
      },
      {
        path: 'portfolio',
        name: 'portfolio',
        component: PortfolioView,
        meta: { fullBleed: true, title: 'Portfolio' },
      },
      { path: 'users/:id', name: 'social-profile', component: ProfileView, meta: { fullBleed: true, title: 'Trang cá nhân' } },
      { path: 'posts/:id', name: 'social-post', component: SocialPostView, meta: { title: 'Bài viết' } },
      { path: 'messages', name: 'messages', component: MessagesView, meta: { requiresAuth: true, title: 'Tin nhắn' } },
      { path: 'notifications', name: 'notifications', component: NotificationsView, meta: { requiresAuth: true, title: 'Thông báo' } },
      { path: 'settings/account', name: 'account-settings', component: AccountSettingsView, meta: { requiresAuth: true, title: 'Cài đặt tài khoản' } },
      { path: 'orders', name: 'orders', component: OrdersView, meta: { requiresAuth: true, title: 'Đơn hàng của tôi' } },
      { path: 'my-bookings', name: 'my-bookings', component: BookingsView, meta: { requiresAuth: true, title: 'Lịch của tôi' } },
      { path: 'my-bookings/:id', name: 'booking-detail', component: BookingDetailView, meta: { requiresAuth: true, title: 'Chi tiết lịch sân' } },
      { path: 'orders/:id', name: 'order-detail', component: OrderDetailView, meta: { title: 'Chi tiết đơn hàng' } },
      { path: 'payment/result', name: 'payment-result', component: PaymentResultView, meta: { title: 'Kiểm tra thanh toán' } },
      {
        path: 'games',
        name: 'cr-lobby',
        component: CrLobbyView,
        meta: { title: 'Capital Rivals', titleKey: 'titles.crLobby' },
      },
      {
        path: 'games/cr/:code',
        name: 'cr-room',
        component: CrRoomView,
        meta: { fullBleed: true, title: 'Capital Rivals', titleKey: 'titles.crRoom' },
      },
      {
        path: 'games/tour/studio',
        name: 'tour-studio',
        component: TourAssetStudio,
        meta: { title: 'JB Tour assets', titleKey: 'titles.tourStudio' },
      },
    ],
  },

  {
    path: '/admin',
    component: AdminApp,
    meta: { requiresAuth: true, requiresAdmin: true },
    children: [
      { path: '', redirect: { name: 'admin-dashboard' } },
      { path: 'orders', name: 'admin-orders', component: OrdersManager, meta: { title: 'Quản lý đơn hàng' } },
      { path: 'payments', name: 'admin-payments', component: PaymentsManager, meta: { title: 'Đối soát thanh toán' } },
      { path: 'bookings', name: 'admin-bookings', component: BookingCalendar, meta: { title: 'Lịch quản trị sân' } },
      { path: 'promotions', name: 'admin-promotions', component: PromotionsManager, meta: { title: 'Khuyến mãi' } },
      { path: 'social-reports', name: 'admin-social-reports', component: SocialReportsView, meta: { title: 'Báo cáo cộng đồng' } },
      { path: 'content-studio', name: 'admin-content-studio', component: ContentStudioDashboard, meta: { title: 'Content Studio' } },
      {
        path: 'dashboard',
        name: 'admin-dashboard',
        component: AdminDashboard,
        meta: { title: 'Tổng quan' },
      },
      {
        path: 'courts',
        name: 'admin-courts',
        component: CourtsManager,
        meta: { title: 'Quản lý sân' },
      },
      {
        path: 'products',
        name: 'admin-products',
        component: ProductsManager,
        meta: { title: 'Sản phẩm' },
      },
      {
        path: 'members',
        name: 'admin-members',
        component: MembersManager,
        meta: { title: 'Thành viên' },
      },
      {
        path: 'news',
        name: 'admin-news',
        component: NewsManager,
        meta: { title: 'Tin tức' },
      },
    ],
  },

  { path: '/:pathMatch(.*)*', name: 'not-found', component: NotFoundView, meta: { title: 'Không tìm thấy trang', titleKey: 'titles.notFound' } },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, savedPosition) {
    // Reset credentials are not element anchors. Passing them to the selector
    // resolver can include the secret fragment in development console warnings.
    if (['reset-password', 'order-detail'].includes(to.name)) return { top: 0 }
    if (savedPosition) return savedPosition
    if (to.hash) return { el: to.hash, behavior: 'smooth' }
    return { top: 0 }
  },
})

function routeNeedsAuth(route) {
  return route.matched.some((record) => record.meta.requiresAuth)
}

router.beforeEach(async (to) => {
  const { bootstrap, bootstrapped, isAuthenticated, isAdmin } = useAuth()

  if (!bootstrapped.value) await bootstrap()

  if (to.meta.guestOnly && isAuthenticated.value) {
    return isAdmin.value ? { name: 'admin-dashboard' } : { name: 'home' }
  }

  if (routeNeedsAuth(to) && !isAuthenticated.value) {
    return { name: 'login', query: to.fullPath === '/' ? {} : { redirect: to.fullPath } }
  }

  if (to.matched.some((r) => r.meta.requiresAdmin) && !isAdmin.value) {
    return { name: 'home' }
  }

  if (to.matched.some((r) => r.meta.adminGoesToPanel) && isAdmin.value) {
    return { name: 'admin-dashboard' }
  }

  return true
})

window.addEventListener('auth:logout', () => {
  const current = router.currentRoute.value
  if (current.meta.guestOnly) return
  // Stay on public storefront pages; only bounce protected ones to login
  if (routeNeedsAuth(current) || current.matched.some((r) => r.meta.requiresAdmin)) {
    router.replace({ name: 'login' })
  }
})

router.afterEach((to) => {
  const { t } = useLocale()
  const title = to.meta.titleKey ? t(to.meta.titleKey) : to.meta.title
  document.title = title ? `${title} — JBadminton` : 'JBadminton'
})

export default router
