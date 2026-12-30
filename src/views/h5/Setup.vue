<template>
  <div class="setup-page">
    <div class="nav-fixed">
      <van-nav-bar :title="t('setup.title')" left-arrow @click-left="handleBack" />
    </div>
    <div class="content-area">
      <div class="setup-header">
        <h2>{{ t('setup.heading') }}</h2>
        <p>{{ t('setup.subtitle') }}</p>
      </div>

      <div class="avatar-section">
        <div class="avatar-preview-wrap">
          <div class="avatar-preview" @click="showAvatarAction">
            <img v-if="avatarPreview" :src="avatarPreview" class="avatar-img" />
            <div v-else class="avatar-placeholder">
              <van-icon name="photograph" size="28" />
              <span>{{ t('setup.avatarUpload') }}</span>
            </div>
            <span
              v-if="zodiacInfo"
              class="zodiac-badge"
              :style="{ background: zodiacInfo.theme }"
            >{{ zodiacInfo.symbol }}</span>
          </div>
        </div>
        <p v-if="zodiacInfo" class="zodiac-label">{{ zodiacLabel }}</p>
        <p class="avatar-hint">{{ t('setup.avatarOptional') }}</p>
      </div>

      <div class="form-section">
        <van-field
          v-model="realName"
          :label="t('setup.realName')"
          :placeholder="t('setup.realNamePlaceholder')"
          maxlength="20"
          :border="false"
          clearable
          required
        />
        <van-field
          :model-value="birthDateDisplay"
          :label="t('setup.birthDate')"
          :placeholder="t('setup.birthDatePlaceholder')"
          readonly
          is-link
          :border="false"
          required
          @click="showDatePicker = true"
        >
          <template v-if="zodiacInfo" #extra>
            <span class="field-zodiac" :style="{ color: zodiacInfo.theme }">{{ zodiacLabel }}</span>
          </template>
        </van-field>
        <van-field
          :model-value="birthTimeDisplay"
          :label="t('setup.birthTime')"
          :placeholder="t('setup.birthTimePlaceholder')"
          readonly
          is-link
          :border="false"
          required
          @click="showTimePicker = true"
        />
        <van-field
          :model-value="phoneDisplay"
          :label="t('setup.phone')"
          readonly
          :border="false"
        />
        <van-field
          v-model="email"
          type="email"
          :label="t('setup.email')"
          :placeholder="t('setup.emailPlaceholder')"
          maxlength="255"
          :border="false"
          clearable
          required
        />
      </div>

      <div v-if="email.trim()" class="email-verify-section">
        <div class="email-verify-row">
          <span v-if="emailVerified" class="verified-badge">
            <van-icon name="passed" /> {{ t('setup.emailVerified') }}
          </span>
          <span v-else class="unverified-hint">{{ t('setup.emailVerifyHint') }}</span>
        </div>
        <van-button
          v-if="!emailVerified"
          size="small"
          plain
          type="primary"
          round
          :loading="sendingVerify"
          :disabled="!isValidEmail"
          @click="handleSendVerify"
        >
          {{ t('setup.sendVerifyEmail') }}
        </van-button>
      </div>

      <div class="actions">
        <van-button type="primary" block round size="large" :loading="saving" @click="handleSave">
          {{ t('setup.saveBtn') }}
        </van-button>
        <van-button plain block round size="large" class="skip-btn" @click="handleSkip">
          {{ t('setup.skipBtn') }}
        </van-button>
      </div>
    </div>

    <van-action-sheet
      v-model:show="showAvatarSheet"
      :title="t('setup.avatarSheetTitle')"
      :actions="avatarActions"
      @select="onAvatarSelect"
    />
    <input ref="fileInputRef" type="file" accept="image/jpeg,image/png,image/webp" style="display: none" @change="onFileChange" />

    <van-popup v-model:show="showDatePicker" position="bottom" round>
      <van-date-picker
        v-model="datePickerValue"
        :title="t('setup.birthDatePickerTitle')"
        :min-date="minDate"
        :max-date="maxDate"
        :confirm-button-text="t('common.confirm')"
        :cancel-button-text="t('common.cancel')"
        @confirm="onDateConfirm"
        @cancel="showDatePicker = false"
      />
    </van-popup>

    <van-popup v-model:show="showTimePicker" position="bottom" round>
      <van-time-picker
        v-model="timePickerValue"
        :title="t('setup.birthTimePickerTitle')"
        :columns-type="['hour', 'minute']"
        :confirm-button-text="t('common.confirm')"
        :cancel-button-text="t('common.cancel')"
        @confirm="onTimeConfirm"
        @cancel="showTimePicker = false"
      />
    </van-popup>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { showToast } from 'vant'
import { useAuthStore } from '@/stores/auth'
import { useI18n } from '@/composables/useI18n'
import { getZodiacFromDate, formatZodiacLabel } from '@/utils/zodiac'
import * as usersApi from '@/api/users'
import * as authApi from '@/api/auth'
import { compressImageFile, validateImageFile } from '@/utils/upload'
import type { ApiResponse } from '@/types'

interface ProfileData {
  phone?: string
  nickname?: string
  real_name?: string
  email?: string
  email_verified?: boolean
  birth_date?: string
  birth_time?: string
  avatar?: string
}

const router = useRouter()
const route = useRoute()
const auth = useAuthStore()
const { t, isZh } = useI18n()

const realName = ref('')
const email = ref('')
const emailVerified = ref(false)
const birthDate = ref('')
const birthTime = ref('')
const phone = ref('')
const avatarPreview = ref('')
const avatarFile = ref<File | null>(null)
const avatarPath = ref('')
const saving = ref(false)
const sendingVerify = ref(false)
const showAvatarSheet = ref(false)
const showDatePicker = ref(false)
const showTimePicker = ref(false)
const fileInputRef = ref<HTMLInputElement | null>(null)

const minDate = new Date(1920, 0, 1)
const maxDate = new Date()
const datePickerValue = ref<string[]>(['1990', '01', '01'])
const timePickerValue = ref<string[]>(['12', '00'])

const phoneDisplay = computed(() => phone.value)
const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/
const isValidEmail = computed(() => emailRegex.test(email.value.trim().toLowerCase()))
const avatarActions = computed(() => [
  { name: t('setup.avatarCamera'), value: 'camera' },
  { name: t('setup.avatarGallery'), value: 'gallery' },
  { name: t('setup.avatarDefault'), value: 'default' },
])

const birthDateDisplay = computed(() => {
  if (!birthDate.value) return ''
  const [y, m, d] = birthDate.value.split('-')
  if (!y || !m || !d) return birthDate.value
  return isZh.value ? `${y}年${Number(m)}月${Number(d)}日` : `${y}-${m}-${d}`
})

const birthTimeDisplay = computed(() => {
  if (!birthTime.value) return ''
  const [h, m] = birthTime.value.split(':')
  if (!h || !m) return birthTime.value
  return isZh.value ? `${h}:${m}` : formatTime12(Number(h), Number(m))
})

const zodiacInfo = computed(() => getZodiacFromDate(birthDate.value))
const zodiacLabel = computed(() =>
  zodiacInfo.value ? formatZodiacLabel(zodiacInfo.value, isZh.value ? 'zh-CN' : 'en') : '',
)

function formatTime12(hour: number, minute: number) {
  const suffix = hour >= 12 ? 'PM' : 'AM'
  const h12 = hour % 12 || 12
  return `${h12}:${String(minute).padStart(2, '0')} ${suffix}`
}

function syncPickerFromValues() {
  if (birthDate.value) {
    const [y, m, d] = birthDate.value.split('-')
    if (y && m && d) datePickerValue.value = [y, m, d]
  }
  if (birthTime.value) {
    const [h, m] = birthTime.value.split(':')
    if (h && m) timePickerValue.value = [h, m]
  }
}

function resolvePhone(profilePhone?: string) {
  const fromQuery = typeof route.query.phone === 'string' ? route.query.phone : ''
  const fromStorage = localStorage.getItem('last_phone') || ''
  const fromAuth = auth.user?.phone || ''
  phone.value = fromQuery || fromStorage || fromAuth || profilePhone || ''
  if (auth.user && phone.value && !auth.user.phone) {
    auth.user.phone = phone.value
  }
}

onMounted(async () => {
  if (!auth.isLoggedIn) {
    router.replace('/login')
    return
  }
  resolvePhone()
  try {
    const res = (await usersApi.getProfile()) as unknown as ApiResponse<ProfileData>
    const data = res.data
    if (!phone.value && data.phone) resolvePhone(data.phone)
    if (data.real_name) realName.value = data.real_name
    else if (data.nickname && !data.nickname.startsWith('用户') && !data.nickname.startsWith('User')) {
      realName.value = data.nickname
    }
    if (data.birth_date) birthDate.value = data.birth_date
    if (data.birth_time) birthTime.value = data.birth_time
    if (data.email) email.value = data.email
    if (data.email_verified) emailVerified.value = data.email_verified
    if (data.avatar) avatarPreview.value = data.avatar
    syncPickerFromValues()
  } catch {
    /* 使用空表单 */
  }
})

function onDateConfirm({ selectedValues }: { selectedValues: string[] }) {
  birthDate.value = selectedValues.map((v, i) => (i > 0 ? v.padStart(2, '0') : v)).join('-')
  showDatePicker.value = false
}

function onTimeConfirm({ selectedValues }: { selectedValues: string[] }) {
  birthTime.value = `${selectedValues[0].padStart(2, '0')}:${selectedValues[1].padStart(2, '0')}`
  showTimePicker.value = false
}

function showAvatarAction() {
  showAvatarSheet.value = true
}

function onFileChange(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  const error = validateImageFile(file)
  if (error) {
    showToast(error)
    ;(e.target as HTMLInputElement).value = ''
    return
  }
  compressImageFile(file, 400, 0.82)
    .then((compressed) => {
      avatarFile.value = compressed
      avatarPreview.value = URL.createObjectURL(compressed)
    })
    .catch(() => showToast('图片处理失败，请换一张试试'))
  ;(e.target as HTMLInputElement).value = ''
}

function onAvatarSelect(action: { value: string }) {
  showAvatarSheet.value = false
  if (action.value === 'default') {
    avatarPreview.value = ''
    avatarFile.value = null
    avatarPath.value = ''
    return
  }
  const input = fileInputRef.value
  if (!input) return
  if (action.value === 'camera') input.setAttribute('capture', 'environment')
  else input.removeAttribute('capture')
  setTimeout(() => input.click(), 200)
}

async function handleSendVerify() {
  const normalized = email.value.trim().toLowerCase()
  if (!emailRegex.test(normalized)) {
    showToast(t('setup.emailInvalid'))
    return
  }

  sendingVerify.value = true
  try {
    await usersApi.updateProfile({ email: normalized })
    email.value = normalized
    const res = await authApi.sendVerifyEmail() as { message?: string }
    showToast(res.message || t('setup.verifyEmailSent'))
  } catch (e: unknown) {
    const err = e as { response?: { data?: { detail?: string; message?: string } } }
    showToast(err?.response?.data?.detail || err?.response?.data?.message || t('setup.verifyEmailFailed'))
  } finally {
    sendingVerify.value = false
  }
}

async function handleSave() {
  if (!realName.value.trim()) {
    showToast(t('setup.realNameRequired'))
    return
  }
  if (!birthDate.value) {
    showToast(t('setup.birthDateRequired'))
    return
  }
  if (!birthTime.value) {
    showToast(t('setup.birthTimeRequired'))
    return
  }
  const normalizedEmail = email.value.trim().toLowerCase()
  if (!normalizedEmail) {
    showToast(t('setup.emailRequired'))
    return
  }
  if (!emailRegex.test(normalizedEmail)) {
    showToast(t('setup.emailInvalid'))
    return
  }

  saving.value = true
  try {
    if (avatarFile.value) {
      avatarPath.value = await usersApi.uploadAvatar(avatarFile.value)
    }

    const data: {
      real_name: string
      email: string
      birth_date: string
      birth_time: string
      nickname?: string
      avatar?: string
    } = {
      real_name: realName.value.trim(),
      email: normalizedEmail,
      birth_date: birthDate.value,
      birth_time: birthTime.value,
      nickname: realName.value.trim(),
    }

    if (avatarPath.value) data.avatar = avatarPath.value
    else if (!avatarFile.value && auth.user?.avatar) data.avatar = auth.user.avatar

    await usersApi.updateProfile(data) as ApiResponse<unknown>
    if (auth.user) {
      auth.user.nickname = data.nickname
      if (data.avatar) auth.user.avatar = data.avatar
    }
    email.value = normalizedEmail
    showToast(t('setup.saveSuccess'))
    router.push(nextPath())
  } catch {
    showToast(t('setup.saveFailed'))
  } finally {
    saving.value = false
  }
}

function handleSkip() {
  router.push(nextPath())
}

function nextPath() {
  const r = route.query.redirect
  return typeof r === 'string' && r.startsWith('/') && !r.startsWith('//') ? r : '/'
}

function handleBack() {
  router.back()
}
</script>

<style scoped>
.setup-page {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: #f7f8fa;
}
.nav-fixed {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 100;
  padding-top: env(safe-area-inset-top, 0px);
  background: #fff;
}
.content-area {
  flex: 1;
  padding: 20px;
  padding-top: calc(66px + env(safe-area-inset-top, 0px));
  padding-left: calc(20px + env(safe-area-inset-left, 0px));
  padding-right: calc(20px + env(safe-area-inset-right, 0px));
  display: flex;
  flex-direction: column;
}
.setup-header {
  text-align: center;
  margin-bottom: 24px;
}
.setup-header h2 {
  font-size: 20px;
  font-weight: 800;
  color: #1e293b;
  margin: 0 0 8px;
}
.setup-header p {
  font-size: 13px;
  color: #64748b;
  line-height: 1.5;
  margin: 0;
}
.avatar-section {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-bottom: 20px;
}
.avatar-preview-wrap {
  position: relative;
}
.zodiac-badge {
  position: absolute;
  right: -4px;
  bottom: -4px;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 2px solid #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  color: #fff;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
}
.zodiac-label {
  margin: 10px 0 0;
  font-size: 14px;
  font-weight: 600;
  color: #475569;
}
.field-zodiac {
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}
.avatar-preview {
  width: 88px;
  height: 88px;
  border-radius: 50%;
  overflow: hidden;
  background: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  border: 2px dashed #cbd5e1;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.04);
}
.avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.avatar-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  color: #94a3b8;
  font-size: 11px;
}
.avatar-hint {
  margin: 8px 0 0;
  font-size: 11px;
  color: #94a3b8;
}
.form-section {
  background: #fff;
  border-radius: 16px;
  margin-bottom: 12px;
  overflow: hidden;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.03);
}
.form-section :deep(.van-field) {
  padding: 14px 16px;
}
.actions {
  margin-top: auto;
  padding-top: 24px;
}
.skip-btn {
  margin-top: 10px;
}
.email-verify-section {
  background: #fff;
  border-radius: 12px;
  padding: 12px 16px;
  margin-bottom: 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.03);
}
.email-verify-row {
  flex: 1;
  min-width: 0;
}
.verified-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  color: #07c160;
}
.unverified-hint {
  font-size: 12px;
  color: #94a3b8;
  line-height: 1.4;
}
</style>