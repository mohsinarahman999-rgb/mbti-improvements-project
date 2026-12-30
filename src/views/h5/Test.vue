<template>
  <div class="test-page">
    <div class="nav-fixed">
      <van-nav-bar :title="navTitle" left-arrow @click-left="handleBack" />
    </div>
    <div class="content-area">
      <div v-if="viewMode === 'loading'" class="loading-wrap">
        <van-loading /> {{ t('test.loading') }}
      </div>

      <template v-else-if="viewMode === 'picker'">
        <div class="picker-head">
          <h2 class="picker-title">{{ t('test.pickLevelTitle') }}</h2>
          <p class="picker-hint">{{ t('test.pickLevelHint') }}</p>
        </div>
        <div class="level-list">
          <button
            v-for="item in levelOptions"
            :key="item.value"
            type="button"
            class="level-card"
            :class="'theme-' + item.value"
            @click="onPickLevel(item.value)"
          >
            <div class="level-card-top">
              <span class="level-tag">{{
                item.value === 1 ? t('home.levelQuick') : item.value === 2 ? t('home.levelStandard') : t('home.levelDeep')
              }}</span>
              <span class="level-count">{{ item.count }} {{ t('home.questionsUnit') }}</span>
            </div>
            <h3 class="level-name">{{ item.name }}</h3>
            <p class="level-desc">{{ item.desc }}</p>
            <span class="level-action">{{ t('home.startTest') }} →</span>
          </button>
        </div>
      </template>

      <template v-else-if="viewMode === 'quiz'">
        <template v-if="loadError">
          <van-empty :description="t('common.loadFailed')">
            <van-button type="primary" round @click="retryLoadQuiz">{{ t('common.retry') }}</van-button>
          </van-empty>
        </template>
        <template v-else-if="questions.length > 0 && currentQuestion">
          <div class="progress-section">
            <div class="progress-meta">
              <span class="progress-label">{{ t('test.progress') }}</span>
              <span class="progress-count">{{ currentIndex + 1 }} / {{ questions.length }}</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" :style="{ width: progress + '%' }" />
            </div>
          </div>

          <div class="question-card">
            <div class="question-index">Q{{ currentIndex + 1 }}</div>
            <h3 class="question-text">{{ currentQuestion.question_text }}</h3>
            <div class="options">
              <div
                :class="['option-item', { active: answers[currentIndex] === 'A' }]"
                @click="selectOption('A')"
              >
                <span class="option-label">A</span>
                <span class="option-text">{{ currentQuestion.option_a }}</span>
              </div>
              <div
                :class="['option-item', { active: answers[currentIndex] === 'B' }]"
                @click="selectOption('B')"
              >
                <span class="option-label">B</span>
                <span class="option-text">{{ currentQuestion.option_b }}</span>
              </div>
            </div>
          </div>

          <div class="nav-buttons">
            <van-button
              v-if="currentIndex > 0"
              class="nav-btn nav-prev"
              plain
              round
              @click="prevQuestion"
            >
              {{ t('common.prev') }}
            </van-button>
            <van-button
              v-if="currentIndex < questions.length - 1"
              class="nav-btn nav-next"
              type="primary"
              round
              :disabled="!answers[currentIndex]"
              @click="nextQuestion"
            >
              {{ t('common.next') }}
            </van-button>
            <van-button
              v-else
              class="nav-btn nav-submit"
              type="primary"
              round
              :disabled="!answers[currentIndex]"
              :loading="submitting"
              @click="submitTest"
            >
              {{ t('common.submit') }}
            </van-button>
          </div>
        </template>
        <van-empty v-else :description="t('common.loadFailed')">
          <van-button type="primary" round @click="retryLoadQuiz">{{ t('common.retry') }}</van-button>
        </van-empty>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { showToast, showLoadingToast, closeToast, showConfirmDialog } from 'vant'
import { useAuthStore } from '@/stores/auth'
import { useI18n } from '@/composables/useI18n'
import { localizeQuestions } from '@/utils/localizeQuestion'
import * as questionsApi from '@/api/questions'
import * as testsApi from '@/api/tests'
import * as usersApi from '@/api/users'
import type { Question, ApiResponse, TestSession } from '@/types'

interface TestProgress { answers: Record<number, string>; currentIndex: number; sessionId: number | null }
interface LevelItem { value: number; name: string; count: number; desc: string }
interface HistoryItem {
  id: number
  status: string
  test_level?: number
  level_name?: string
}

type ViewMode = 'loading' | 'picker' | 'quiz'

const router = useRouter()
const route = useRoute()
const auth = useAuthStore()
const { t, currentLocale, isZh } = useI18n()

const viewMode = ref<ViewMode>('loading')
const questions = ref<Question[]>([])
const currentIndex = ref(0)
const answers = ref<Record<number, string>>({})
const sessionId = ref<number | null>(null)
const activeLevel = ref(1)
const loading = ref(true)
const loadError = ref(false)
const submitting = ref(false)
const levelOptions = ref<LevelItem[]>([
  { value: 1, name: t('home.level1Name'), count: 40, desc: t('home.level1Desc') },
  { value: 2, name: t('home.level2Name'), count: 93, desc: t('home.level2Desc') },
  { value: 3, name: t('home.level3Name'), count: 144, desc: t('home.level3Desc') },
])

/** 内部 router.replace 时跳过 route watch，避免重复初始化 */
let suppressRouteInit = false

function clampIndex() {
  if (questions.value.length === 0) {
    currentIndex.value = 0
    return
  }
  currentIndex.value = Math.min(Math.max(currentIndex.value, 0), questions.value.length - 1)
}

const progress = computed(() => questions.value.length === 0 ? 0 : Math.round(((currentIndex.value + 1) / questions.value.length) * 100))
const displayQuestions = computed(() => localizeQuestions(questions.value, currentLocale.value))
const currentQuestion = computed(() => displayQuestions.value[currentIndex.value])
const navTitle = computed(() => viewMode.value === 'picker' ? t('test.pickLevelTitle') : t('test.title'))

async function syncRouteQuery(query: Record<string, string>) {
  suppressRouteInit = true
  try {
    await router.replace({ path: '/test', query })
  } finally {
    suppressRouteInit = false
  }
}

function clearLocalProgress() {
  localStorage.removeItem('test_progress')
}

async function loadLevelOptions() {
  try {
    const res = (await questionsApi.getQuestionLevels()) as ApiResponse<{
      items: Array<{
        level: number
        name: string
        name_en: string
        desc: string
        desc_en: string
        active_total: number
        expected_total: number
      }>
    }>
    if (res.data?.items?.length) {
      levelOptions.value = res.data.items.map((item) => ({
        value: item.level,
        name: isZh.value ? item.name : item.name_en || item.name,
        count: item.active_total || item.expected_total,
        desc: isZh.value ? item.desc : item.desc_en || item.desc,
      }))
    }
  } catch { /* 使用默认 */ }
}

async function findInProgressSession(): Promise<HistoryItem | null> {
  if (!auth.isLoggedIn) return null
  try {
    const res = await usersApi.getTestHistory(1, 20) as { data: { items: HistoryItem[] } }
    return res.data.items?.find((item) => item.status === 'doing') ?? null
  } catch {
    return null
  }
}

async function loadQuestions(level: number) {
  loading.value = true
  loadError.value = false
  activeLevel.value = level
  try {
    const lv = Math.min(Math.max(level, 1), 3)
    const res = await questionsApi.getQuestions(lv) as ApiResponse<{ items: Question[] }>
    questions.value = res.data.items || []
    if (questions.value.length === 0) loadError.value = true
    clampIndex()
  } catch {
    loadError.value = true
  } finally {
    loading.value = false
  }
}

async function createNewSession(level?: number) {
  const lv = Math.min(Math.max(level ?? activeLevel.value, 1), 3)
  const res = await testsApi.createSession(lv) as ApiResponse<TestSession>
  sessionId.value = res.data.id
  saveProgress()
  await syncAnswers()
}

async function syncAnswers() {
  if (!sessionId.value || Object.keys(answers.value).length === 0) return
  const promises = []
  for (const [idx, opt] of Object.entries(answers.value)) {
    const q = questions.value[Number(idx)]
    if (q) {
      promises.push(testsApi.submitAnswer(sessionId.value, q.id, opt).catch(() => {}))
    }
  }
  if (promises.length > 0) await Promise.all(promises)
}

async function resumeQuiz(resumeId: number, levelHint?: number) {
  viewMode.value = 'quiz'
  const res = await testsApi.getSession(resumeId) as ApiResponse<{
    id: number
    status: string
    test_level: number
    current_question_index: number
    answers: Record<string, string>
  }>
  const d = res.data
  const testLevel = d.test_level || levelHint || 1
  await loadQuestions(testLevel)

  sessionId.value = d.id
  answers.value = {}
  for (const [qid, opt] of Object.entries(d.answers || {})) {
    const idx = questions.value.findIndex((q) => q.id === Number(qid))
    if (idx >= 0) answers.value[idx] = opt
  }
  const answeredCount = Math.min(d.current_question_index ?? 0, questions.value.length)
  currentIndex.value = answeredCount > 0 ? answeredCount - 1 : 0
  clampIndex()
  saveProgress()

  if (String(route.query.level) !== String(testLevel) || String(route.query.resume) !== String(resumeId)) {
    await syncRouteQuery({ resume: String(resumeId), level: String(testLevel) })
  }
}

async function startNewQuiz(level: number) {
  viewMode.value = 'quiz'
  answers.value = {}
  currentIndex.value = 0
  sessionId.value = null
  clearLocalProgress()
  await loadQuestions(level)
  if (loadError.value) return

  if (auth.isLoggedIn) {
    await createNewSession(level)
  }
  await syncRouteQuery({ level: String(level) })
}

async function showLevelPicker() {
  await loadLevelOptions()
  viewMode.value = 'picker'
  loading.value = false
}

async function handleNavEntry() {
  if (!auth.isLoggedIn) {
    await showLevelPicker()
    return
  }

  const inProgress = await findInProgressSession()
  if (inProgress) {
    const levelLabel = inProgress.level_name || levelOptions.value.find((l) => l.value === inProgress.test_level)?.name || t('profile.defaultTestName')
    try {
      await showConfirmDialog({
        title: t('test.resumeTitle'),
        message: t('test.resumeMessage').replace('{level}', levelLabel),
        confirmButtonText: t('test.resumeConfirm'),
        cancelButtonText: t('test.resumeDecline'),
      })
      await resumeQuiz(inProgress.id, inProgress.test_level || 1)
      return
    } catch {
      /* 用户选择开始新测试 */
    }
  }

  await showLevelPicker()
}

async function initFromRoute() {
  viewMode.value = 'loading'
  loading.value = true
  loadError.value = false

  // 游客答完后登录/注册返回：恢复答案并直接出结果
  if (route.query.restore && auth.isLoggedIn) {
    try {
      if (await restoreGuestProgress()) return
    } catch {
      showToast(t('common.loadFailed'))
    }
  }

  const resumeId = Number(route.query.resume)
  const levelParam = route.query.level
  const entryNav = route.query.entry === 'nav'

  if (resumeId && auth.isLoggedIn) {
    try {
      await resumeQuiz(resumeId, levelParam ? Number(levelParam) : undefined)
      return
    } catch {
      showToast(t('common.loadFailed'))
    }
  }

  if (levelParam && !entryNav && !resumeId) {
    await startNewQuiz(Number(levelParam))
    return
  }

  await handleNavEntry()
}

async function restoreGuestProgress() {
  const saved = JSON.parse(localStorage.getItem('guest_progress') || 'null')
  // 超过 1 小时作废，避免共用设备时串号
  if (!saved || Date.now() - saved.savedAt > 3600_000) return false
  viewMode.value = 'quiz'
  await loadQuestions(saved.level)
  if (loadError.value) return true
  answers.value = saved.answers
  currentIndex.value = saved.currentIndex
  clampIndex()
  sessionId.value = null
  await createNewSession(saved.level)
  localStorage.removeItem('guest_progress')
  await submitTest()
  return true
}

async function onPickLevel(level: number) {
  loading.value = true
  await startNewQuiz(level)
}

async function retryLoadQuiz() {
  if (sessionId.value && route.query.resume) {
    await resumeQuiz(Number(route.query.resume), activeLevel.value)
  } else if (route.query.level) {
    await startNewQuiz(Number(route.query.level))
  } else {
    await loadQuestions(activeLevel.value)
  }
}

watch(
  () => [route.query.resume, route.query.level, route.query.entry] as const,
  () => {
    if (suppressRouteInit) return
    initFromRoute()
  },
  { immediate: true },
)

async function selectOption(option: string) {
  answers.value[currentIndex.value] = option
  saveProgress()
  if (sessionId.value) {
    try {
      await testsApi.submitAnswer(sessionId.value, questions.value[currentIndex.value].id, option)
    } catch (e: unknown) {
      const err = e as { response?: { status: number } }
      if (err.response?.status === 404) {
        try {
          await createNewSession()
          if (sessionId.value) {
            await testsApi.submitAnswer(sessionId.value, questions.value[currentIndex.value].id, option)
          }
        } catch { /* ignore */ }
      }
    }
  }
}

function nextQuestion() {
  if (currentIndex.value < questions.value.length - 1) {
    currentIndex.value++
    saveProgress()
  }
}

function prevQuestion() {
  if (currentIndex.value > 0) {
    currentIndex.value--
    saveProgress()
  }
}

function saveProgress() {
  localStorage.setItem('test_progress', JSON.stringify({
    answers: answers.value,
    currentIndex: currentIndex.value,
    sessionId: sessionId.value,
  }))
}

async function submitTest() {
  if (submitting.value) return
  if (!auth.isLoggedIn) {
    localStorage.setItem('guest_progress', JSON.stringify({
      level: activeLevel.value,
      answers: answers.value,
      currentIndex: currentIndex.value,
      savedAt: Date.now(),
    }))
    showToast(t('test.loginRequired'))
    router.push({ path: '/login', query: { redirect: '/test?restore=1' } })
    return
  }
  submitting.value = true
  showLoadingToast({ message: t('test.calculating'), forbidClick: true })
  try {
    if (!sessionId.value) await createNewSession()
    await syncAnswers()

    let res: ApiResponse<{ session_id: number }>
    try {
      res = await testsApi.finishTest(sessionId.value!) as ApiResponse<{ session_id: number }>
    } catch (e: unknown) {
      const err = e as { response?: { status?: number; data?: { detail?: string } } }
      if (err.response?.status === 404) {
        await createNewSession()
        await syncAnswers()
        res = await testsApi.finishTest(sessionId.value!) as ApiResponse<{ session_id: number }>
      } else if (
        err.response?.status === 400
        && sessionId.value
        && String(err.response?.data?.detail || '').includes('已完成')
      ) {
        clearLocalProgress()
        closeToast()
        router.push(`/result/${sessionId.value}`)
        return
      } else {
        throw e
      }
    }

    clearLocalProgress()
    closeToast()
    router.push(`/result/${res.data.session_id}`)
  } catch {
    closeToast()
    showToast(t('test.submitFailed'))
  } finally {
    submitting.value = false
  }
}

function handleBack() {
  if (viewMode.value === 'picker') {
    router.push('/')
    return
  }

  if (Object.keys(answers.value).length > 0) {
    showConfirmDialog({
      title: t('test.exitTitle'),
      message: t('test.exitMessage'),
      confirmButtonText: t('common.confirm'),
      cancelButtonText: t('common.cancel'),
    }).then(() => {
      saveProgress()
      const curQ = questions.value[currentIndex.value]
      if (sessionId.value && curQ && answers.value[currentIndex.value]) {
        testsApi.submitAnswer(sessionId.value, curQ.id, answers.value[currentIndex.value]).catch(() => {})
      }
      router.back()
    }).catch(() => {})
  } else {
    router.back()
  }
}
</script>

<style scoped>
.test-page {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: #f1f5f9;
}

.nav-fixed {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 100;
  padding-top: env(safe-area-inset-top, 0px);
  background: #fff;
  box-shadow: 0 1px 0 rgba(15, 23, 42, 0.06);
}

.content-area {
  flex: 1;
  display: flex;
  flex-direction: column;
  padding: 16px;
  padding-top: calc(56px + env(safe-area-inset-top, 0px));
  padding-bottom: calc(24px + env(safe-area-inset-bottom, 0px));
  padding-left: calc(16px + env(safe-area-inset-left, 0px));
  padding-right: calc(16px + env(safe-area-inset-right, 0px));
}

.loading-wrap {
  text-align: center;
  padding: 60px 0;
  color: #64748b;
}

.picker-head {
  margin-bottom: 20px;
}

.picker-title {
  margin: 0 0 8px;
  font-size: 22px;
  font-weight: 800;
  color: #1e293b;
}

.picker-hint {
  margin: 0;
  font-size: 14px;
  color: #64748b;
  line-height: 1.6;
}

.level-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.level-card {
  width: 100%;
  text-align: left;
  border: none;
  border-radius: 18px;
  padding: 18px;
  cursor: pointer;
  background: #fff;
  box-shadow: 0 4px 20px rgba(15, 23, 42, 0.06);
  border: 1px solid #e2e8f0;
  transition: transform 0.15s ease;
}

.level-card:active {
  transform: scale(0.98);
}

.level-card.theme-1 { border-top: 4px solid #22c55e; }
.level-card.theme-2 { border-top: 4px solid #6366f1; }
.level-card.theme-3 { border-top: 4px solid #a855f7; }

.level-card-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}

.level-tag {
  font-size: 11px;
  font-weight: 700;
  color: #6366f1;
  background: #eef2ff;
  padding: 4px 10px;
  border-radius: 999px;
}

.level-count {
  font-size: 12px;
  color: #94a3b8;
  font-weight: 600;
}

.level-name {
  margin: 0 0 8px;
  font-size: 18px;
  font-weight: 700;
  color: #1e293b;
}

.level-desc {
  margin: 0 0 12px;
  font-size: 13px;
  line-height: 1.6;
  color: #64748b;
}

.level-action {
  font-size: 14px;
  font-weight: 700;
  color: #4f46e5;
}

.progress-section {
  margin-bottom: 16px;
}
.progress-meta {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}
.progress-label {
  font-size: 12px;
  font-weight: 600;
  color: #64748b;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}
.progress-count {
  font-size: 13px;
  font-weight: 700;
  color: #4f46e5;
}
.progress-track {
  height: 6px;
  background: #e2e8f0;
  border-radius: 100px;
  overflow: hidden;
}
.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, #6366f1, #818cf8);
  border-radius: 100px;
  transition: width 0.35s ease;
}

.question-card {
  flex: 1;
  background: #fff;
  border-radius: 20px;
  padding: 24px 20px;
  margin-bottom: 20px;
  box-shadow: 0 4px 24px rgba(15, 23, 42, 0.06);
  border: 1px solid rgba(226, 232, 240, 0.8);
}

.question-index {
  display: inline-block;
  font-size: 11px;
  font-weight: 800;
  color: #6366f1;
  background: #eef2ff;
  padding: 4px 10px;
  border-radius: 6px;
  margin-bottom: 14px;
  letter-spacing: 0.5px;
}

.question-text {
  font-size: 17px;
  font-weight: 600;
  line-height: 1.65;
  margin: 0 0 24px;
  color: #1e293b;
  text-align: left;
  word-break: break-word;
  overflow-wrap: anywhere;
}

.options {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.option-item {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 16px;
  border-radius: 14px;
  background: #f8fafc;
  border: 1.5px solid #e2e8f0;
  cursor: pointer;
  transition: all 0.2s ease;
  -webkit-tap-highlight-color: transparent;
}

.option-item:active {
  transform: scale(0.98);
}

.option-item.active {
  background: linear-gradient(135deg, #6366f1 0%, #818cf8 100%);
  border-color: transparent;
  box-shadow: 0 4px 16px rgba(99, 102, 241, 0.35);
}

.option-label {
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: #fff;
  color: #6366f1;
  font-size: 13px;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-top: 1px;
}

.option-item.active .option-label {
  background: rgba(255, 255, 255, 0.25);
  color: #fff;
}

.option-text {
  flex: 1;
  min-width: 0;
  font-size: 15px;
  line-height: 1.55;
  color: #334155;
  text-align: left;
  word-break: break-word;
  overflow-wrap: anywhere;
  white-space: normal;
}

.option-item.active .option-text {
  color: #fff;
}

.nav-buttons {
  display: flex;
  gap: 12px;
  margin-top: auto;
}

.nav-btn {
  flex: 1;
  height: 46px !important;
  font-size: 15px !important;
  font-weight: 600 !important;
}

.nav-prev {
  flex: 0 0 auto;
  min-width: 100px;
  color: #64748b !important;
  border-color: #e2e8f0 !important;
}

.nav-next,
.nav-submit {
  background: linear-gradient(135deg, #6366f1, #818cf8) !important;
  border: none !important;
}
</style>