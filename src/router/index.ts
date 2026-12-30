import { createRouter, createWebHistory } from 'vue-router'
import H5Layout from '@/layouts/H5Layout.vue'
import AdminLayout from '@/layouts/AdminLayout.vue'
import { useAuthStore } from '@/stores/auth'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      component: H5Layout,
      children: [
        { path: '', name: 'Home', component: () => import('@/views/h5/Home.vue'), meta: { title: '首页' } },
        { path: 'login', name: 'Login', component: () => import('@/views/h5/Login.vue'), meta: { title: '登录' } },
        { path: 'forgot-password', name: 'ForgotPassword', component: () => import('@/views/h5/ForgotPassword.vue'), meta: { title: '忘记密码' } },
        { path: 'reset-password', name: 'ResetPassword', component: () => import('@/views/h5/ResetPassword.vue'), meta: { title: '重置密码' } },
        { path: 'verify-email', name: 'VerifyEmail', component: () => import('@/views/h5/VerifyEmail.vue'), meta: { title: '验证邮箱' } },
        { path: 'test', name: 'Test', component: () => import('@/views/h5/Test.vue'), meta: { title: '答题' } },
        { path: 'result/:id', name: 'Result', component: () => import('@/views/h5/Result.vue'), meta: { title: '测试结果', requiresAuth: true } },
        { path: 'profile', name: 'Profile', component: () => import('@/views/h5/Profile.vue'), meta: { title: '个人中心', requiresAuth: true } },
        { path: 'setup', name: 'Setup', component: () => import('@/views/h5/Setup.vue'), meta: { title: '完善资料', requiresAuth: true } },
        { path: 'history', name: 'History', component: () => import('@/views/h5/History.vue'), meta: { title: '历史记录', requiresAuth: true } },
        { path: 'settings', name: 'Settings', component: () => import('@/views/h5/Settings.vue'), meta: { title: '设置', requiresAuth: true } },
        { path: 'zodiac-guide', name: 'ZodiacGuide', component: () => import('@/views/h5/ZodiacGuide.vue'), meta: { title: '星座小知识', requiresAuth: true } },
      ],
    },
    {
      path: '/admin',
      component: AdminLayout,
      children: [
        { path: 'login', name: 'AdminLogin', component: () => import('@/views/admin/Login.vue'), meta: { title: '管理员登录' } },
        { path: '', name: 'AdminDashboard', component: () => import('@/views/admin/Dashboard.vue'), meta: { title: '仪表盘' } },
        { path: 'users', name: 'AdminUsers', component: () => import('@/views/admin/Users.vue'), meta: { title: '用户管理' } },
        { path: 'users/:id', name: 'AdminUserDetail', component: () => import('@/views/admin/UserDetail.vue'), meta: { title: '用户详情' } },
        { path: 'questions', name: 'AdminQuestions', component: () => import('@/views/admin/Questions.vue'), meta: { title: '题库管理' } },
        { path: 'types', name: 'AdminTypes', component: () => import('@/views/admin/Types.vue'), meta: { title: '人格类型' } },
        { path: 'types/:code', name: 'AdminTypeEdit', component: () => import('@/views/admin/TypeEdit.vue'), meta: { title: '编辑类型' } },
        { path: 'candidates', name: 'AdminCandidates', component: () => import('@/views/admin/Candidates.vue'), meta: { title: '候选人看板' } },
        { path: 'tests', name: 'AdminTestSessions', component: () => import('@/views/admin/TestSessions.vue'), meta: { title: '测试记录' } },
        { path: 'site-settings', name: 'AdminSiteSettings', component: () => import('@/views/admin/SiteSettings.vue'), meta: { title: '站点配置' } },
      ],
    },
  ],
})

router.beforeEach((to) => {
  if (!to.meta.requiresAuth) return true

  // 分享链接带 token 时可免登录查看测试结果
  if (to.name === 'Result' && to.query.token) return true

  const auth = useAuthStore()
  if (auth.isLoggedIn) return true

  return {
    name: 'Login',
    query: { redirect: to.fullPath },
  }
})

export default router