<template>
  <div class="login-page">
    <div class="nav-fixed">
      <van-nav-bar :title="t('login.title')" left-arrow @click-left="$router.back()" />
    </div>
    <div class="content-area">
      <div class="login-box">
        <h2>{{ appName || t('login.appName') }}</h2>
        <p>{{ t('login.subtitle') }}</p>

        <!-- 语言选择 -->
        <div class="lang-picker">
          <span class="lang-label">{{ t('login.language') }}</span>
          <div class="lang-btns">
            <button type="button" class="lang-btn" :class="{ active: !isZh }" @click="setLocale('en')">English</button>
            <button type="button" class="lang-btn" :class="{ active: isZh }" @click="setLocale('zh-CN')">中文</button>
          </div>
        </div>

        <van-tabs v-model:active="activeTab" class="login-tabs" :lazy-render="false">
          <van-tab :title="t('login.tabPassword')">
            <van-field v-model="phone3" type="tel" :placeholder="t('login.phonePlaceholder')" maxlength="20" :border="false" class="phone-input" @update:model-value="onPhone3Input"><template #left-icon><van-icon name="phone-o" /></template></van-field>
            <van-field v-model="password3" type="password" :placeholder="t('login.passwordPlaceholder')" :border="false" class="phone-input"><template #left-icon><van-icon name="lock" /></template></van-field>
            <van-button type="primary" block round size="large" :loading="pwdLoading" :disabled="!isValidPhone3 || !password3" @click="handlePwdLogin">
              {{ pwdLoading ? t('login.loginLoading') : t('login.loginBtn') }}
            </van-button>
            <p class="forgot-link">
              <router-link to="/forgot-password">{{ t('login.forgotPassword') }}</router-link>
            </p>
          </van-tab>

          <van-tab :title="t('login.tabRegister')">
            <van-field v-model="phone2" type="tel" :placeholder="t('login.phonePlaceholder')" maxlength="20" :border="false" class="phone-input" @update:model-value="onPhone2Input"><template #left-icon><van-icon name="phone-o" /></template></van-field>
            <van-field v-model="password" type="password" :placeholder="t('login.passwordRegisterPlaceholder')" :border="false" class="phone-input"><template #left-icon><van-icon name="lock" /></template></van-field>
            <div class="password-rules">
              <p class="password-rules-title">{{ t('login.passwordRulesTitle') }}</p>
              <ul class="password-rules-list">
                <li
                  v-for="key in passwordRuleKeys"
                  :key="key"
                  class="password-rule-item"
                  :class="{ met: passwordRules[key], active: password.length > 0 }"
                >
                  <van-icon :name="passwordRules[key] ? 'success' : 'circle'" size="14" />
                  <span>{{ t(`login.passwordRule_${key}`) }}</span>
                </li>
              </ul>
            </div>
            <van-field v-model="confirmPassword" type="password" :placeholder="t('login.passwordConfirmPlaceholder')" :border="false" class="phone-input" :error-message="confirmPasswordError"><template #left-icon><van-icon name="lock" /></template></van-field>
            <van-button type="primary" block round size="large" :loading="regLoading" :disabled="!canRegister" @click="handleRegister">
              {{ regLoading ? t('login.registerLoading') : t('login.registerBtn') }}
            </van-button>
            <p v-if="registerHint" class="register-hint">{{ registerHint }}</p>
            <p class="tip">{{ t('login.registerTip') }}</p>
          </van-tab>
        </van-tabs>

        <p class="tip bottom-tip">
          {{ t('login.agreementPrefix') }}
          <a class="link" @click.prevent="handleAgreement('agreement')">{{ t('login.agreement') }}</a>
          {{ t('login.and') }}
          <a class="link" @click.prevent="handleAgreement('privacy')">{{ t('login.privacy') }}</a>
        </p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { showToast, showDialog } from 'vant'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useI18n } from '@/composables/useI18n'
import { useSiteConfig } from '@/composables/useSiteConfig'
import { isStrongPassword, checkPasswordRules, PASSWORD_RULE_KEYS } from '@/utils/password'

const router = useRouter()
const auth = useAuthStore()
const { t, setLocale, isZh } = useI18n()
const { appName, legalText } = useSiteConfig()

const activeTab = ref(0)
/** 仅校验纯数字（非空） */
const phoneRegex = /^\d+$/

function normalizePhone(value: string) {
  return value.replace(/\D/g, '').slice(0, 20)
}

const phone3 = ref('')
const password3 = ref('')
const pwdLoading = ref(false)
const isValidPhone3 = computed(() => phoneRegex.test(normalizePhone(phone3.value)))

const phone2 = ref('')
const password = ref('')
const confirmPassword = ref('')
const regLoading = ref(false)
const isValidPhone2 = computed(() => phoneRegex.test(normalizePhone(phone2.value)))
const passwordRuleKeys = PASSWORD_RULE_KEYS
const passwordRules = computed(() => checkPasswordRules(password.value))
const canRegister = computed(
  () => isValidPhone2.value && isStrongPassword(password.value.trim()),
)
const confirmPasswordError = computed(() => {
  if (!confirmPassword.value) return ''
  if (password.value !== confirmPassword.value) return t('login.passwordMismatch')
  return ''
})
const registerHint = computed(() => {
  if (canRegister.value) {
    if (!confirmPassword.value) return t('login.confirmPasswordHint')
    if (password.value !== confirmPassword.value) return t('login.passwordMismatch')
    return ''
  }
  if (!phone2.value) return t('login.phoneRequired')
  if (!isValidPhone2.value) return t('login.invalidPhone')
  return ''
})

function onPhone3Input(value: string) {
  phone3.value = normalizePhone(value)
}

function onPhone2Input(value: string) {
  phone2.value = normalizePhone(value)
}

function syncPhoneToRegister() {
  const source = normalizePhone(phone2.value) || normalizePhone(phone3.value)
  if (source) phone2.value = source
}

watch(activeTab, (tab) => {
  if (tab === 1) syncPhoneToRegister()
})

function getRedirect() {
  const r = (router.currentRoute.value.query.redirect as string) || '/'
  if (r === '/setup') return r
  return r
}

onMounted(() => {
  const saved = localStorage.getItem('last_phone')
  if (saved) phone3.value = normalizePhone(saved)
})

async function handlePwdLogin() {
  const normalizedPhone = normalizePhone(phone3.value)
  if (!phoneRegex.test(normalizedPhone)) { showToast(t('login.invalidPhone')); return }
  if (!password3.value) { showToast(t('login.passwordRequired')); return }
  pwdLoading.value = true
  try {
    await auth.loginWithPassword(normalizedPhone, password3.value)
    localStorage.setItem('last_phone', normalizedPhone)
    showToast(t('login.loginSuccess'))
    router.push(getRedirect())
  } catch (e: unknown) {
    const err = e as { response?: { data?: { message?: string; detail?: string } } }
    const msg = err?.response?.data?.detail || err?.response?.data?.message
    showToast(msg || t('login.loginFailed'))
  } finally { pwdLoading.value = false }
}

async function handleRegister() {
  const normalizedPhone = normalizePhone(phone2.value)
  if (!phoneRegex.test(normalizedPhone)) { showToast(t('login.invalidPhone')); return }
  const pwd = password.value.trim()
  const confirmPwd = confirmPassword.value.trim()
  if (!isStrongPassword(pwd)) { showToast(t('login.passwordMin')); return }
  if (!confirmPwd) { showToast(t('login.confirmPasswordRequired')); return }
  if (pwd !== confirmPwd) { showToast(t('login.passwordMismatch')); return }
  regLoading.value = true
  try {
    await auth.registerWithPassword(normalizedPhone, pwd)
    localStorage.setItem('last_phone', normalizedPhone)
    showToast(t('login.registerSuccess'))
    if (getRedirect().startsWith('/test')) { router.push(getRedirect()); return }
    router.push({ path: '/setup', query: { phone: normalizedPhone, redirect: getRedirect() } })
  } catch (e: unknown) {
    const err = e as { response?: { data?: { message?: string; detail?: string } } }
    const msg = err?.response?.data?.detail || err?.response?.data?.message
    showToast(msg || t('login.registerFailed'))
  } finally { regLoading.value = false }
}

function handleAgreement(type: 'agreement' | 'privacy') {
  const title = type === 'agreement' ? t('login.agreementTitle') : t('login.privacyTitle')
  const configured = legalText(type)
  const message = configured || (type === 'agreement' ? t('login.agreementMsg') : t('login.privacyMsg'))
  showDialog({ title, message, confirmButtonText: t('login.dialogOk') })
}
</script>

<style scoped>
.login-page { min-height: 100vh; display: flex; flex-direction: column; background: #f7f8fa; }
.nav-fixed { position: fixed; top: 0; left: 0; right: 0; z-index: 100; padding-top: env(safe-area-inset-top, 0px); background: #fff; }
.content-area { flex: 1; display: flex; align-items: center; justify-content: center; padding: 20px; padding-top: calc(66px + env(safe-area-inset-top, 0px)); padding-left: calc(20px + env(safe-area-inset-left, 0px)); padding-right: calc(20px + env(safe-area-inset-right, 0px)); }
.login-box { width: 100%; max-width: 360px; text-align: center; }
.login-box h2 { font-size: 24px; margin-bottom: 6px; }
.login-box > p { font-size: 14px; color: #666; margin-bottom: 16px; }
.lang-picker { display: flex; align-items: center; justify-content: center; gap: 12px; margin-bottom: 20px; padding: 10px 12px; background: #fff; border-radius: 12px; box-shadow: 0 1px 6px rgba(0,0,0,0.06); }
.lang-label { font-size: 13px; color: #666; white-space: nowrap; }
.lang-btns { display: flex; gap: 8px; }
.lang-btn { border: 1px solid #ddd; background: #f7f8fa; color: #666; font-size: 13px; padding: 6px 16px; border-radius: 20px; cursor: pointer; transition: all 0.2s; }
.lang-btn.active { background: #667eea; border-color: #667eea; color: #fff; font-weight: 600; }
.login-tabs { margin-bottom: 10px; }
.phone-input { background: #f7f8fa; border-radius: 24px; padding: 8px 16px; margin: 12px 0; }
.password-rules {
  margin: -4px 4px 8px;
  padding: 10px 12px;
  background: #fff;
  border: 1px solid #eef0f3;
  border-radius: 12px;
  text-align: left;
}
.password-rules-title {
  margin: 0 0 8px;
  font-size: 12px;
  font-weight: 600;
  color: #666;
}
.password-rules-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.password-rule-item {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #999;
  line-height: 1.4;
}
.password-rule-item.active { color: #ee0a24; }
.password-rule-item.met { color: #07c160; }
.password-rule-item.met :deep(.van-icon) { color: #07c160; }
.tip { font-size: 12px; color: #999; margin-top: 12px; }
.register-hint { font-size: 12px; color: #ee0a24; margin-top: 8px; text-align: center; }
.forgot-link { text-align: right; margin-top: 8px; font-size: 13px; }
.forgot-link a { color: #667eea; text-decoration: none; }
.tip .link, .tip a { color: #1989fa; text-decoration: none; cursor: pointer; }
.bottom-tip { margin-top: 20px; }
</style>