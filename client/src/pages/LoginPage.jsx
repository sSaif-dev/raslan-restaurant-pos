import { useState } from "react"
import { useAuth } from "../contexts/auth-context"
import { User, Lock, Eye, EyeOff } from "lucide-react"

function LoginForm() {
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState("")
  const { login, loading } = useAuth()

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (loading) return // Prevent double submission
    
    if (!username || !password) {
      setError("الرجاء إدخال اسم المستخدم وكلمة المرور")
      return
    }
    
    setError("") // Clear any previous error
    await login(username, password)
  }


  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6 [&_h1]:!text-4xl [&_h2]:!text-3xl [&_label]:!text-lg [&_.card>p]:!text-base">
      <div className="w-full max-w-lg">
        {/* Logo */}
        <div className="text-center mb-10">
          <div className="inline-flex items-center justify-center mb-5">
            <img
              src="/logo.png"
              alt="مطعم رسلان"
              className="h-28 w-auto object-contain"
            />
          </div>
          <h1 className="text-2xl font-bold text-foreground">مطعم رسلان</h1>
        </div>

        {/* Login Card */}
        <div className="card p-8 lg:p-10">
          <h2 className="text-xl font-semibold text-foreground mb-6 text-center">تسجيل الدخول</h2>

          <form onSubmit={handleSubmit} className="space-y-6">
            {error && (
              <div className="p-4 rounded-lg bg-danger/10 border border-danger/20 text-danger text-base">{error}</div>
            )}

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">اسم المستخدم</label>
              <div className="relative">
                <User className="absolute right-4 top-1/2 -translate-y-1/2 w-6 h-6 text-foreground" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="input-field min-h-14 pr-12 text-lg"
                  placeholder="أدخل اسم المستخدم"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">كلمة المرور</label>
              <div className="relative">
                <Lock className="absolute right-4 top-1/2 -translate-y-1/2 w-6 h-6 text-foreground" />
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input-field min-h-14 pr-12 pl-12 text-lg"
                  placeholder="أدخل كلمة المرور"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="w-6 h-6" /> : <Eye className="w-6 h-6" />}
                </button>
              </div>
            </div>

            <button type="submit" className="btn-primary w-full py-4 text-xl" disabled={loading}>
              {loading ? "جاري تسجيل الدخول..." : "دخول"}
            </button>
          </form>

          <p className="text-center text-xs text-foreground mt-6">استخدم بياناتك للدخول إلى النظام</p>
        </div>
      </div>
    </div>
  )
}


export default function LoginPage() {
  return <LoginForm />
}
