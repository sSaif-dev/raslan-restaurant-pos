import React, { useState, useEffect } from 'react'
import { Calculator as CalculatorIcon, X, Delete } from 'lucide-react'

export default function Calculator() {
  const [isOpen, setIsOpen] = useState(false)
  const [display, setDisplay] = useState('0')
  const [previousValue, setPreviousValue] = useState(null)
  const [operation, setOperation] = useState(null)
  const [waitingForNewValue, setWaitingForNewValue] = useState(false)

  const inputNumber = (num) => {
    if (waitingForNewValue) {
      setDisplay(String(num))
      setWaitingForNewValue(false)
    } else {
      setDisplay(display === '0' ? String(num) : display + num)
    }
  }

  const inputDecimal = () => {
    if (waitingForNewValue) {
      setDisplay('0.')
      setWaitingForNewValue(false)
    } else if (display.indexOf('.') === -1) {
      setDisplay(display + '.')
    }
  }

  const clear = () => {
    setDisplay('0')
    setPreviousValue(null)
    setOperation(null)
    setWaitingForNewValue(false)
  }

  const backspace = () => {
    if (waitingForNewValue) return
    if (display.length <= 1) {
      setDisplay('0')
    } else {
      setDisplay(display.slice(0, -1))
    }
  }

  const performOperation = (nextOperation) => {
    const inputValue = parseFloat(display)

    if (previousValue === null) {
      setPreviousValue(inputValue)
    } else if (operation) {
      const currentValue = previousValue || 0
      const newValue = calculate(currentValue, inputValue, operation)

      setDisplay(String(newValue))
      setPreviousValue(newValue)
    }

    setWaitingForNewValue(true)
    setOperation(nextOperation)
  }

  const calculate = (firstValue, secondValue, operation) => {
    switch (operation) {
      case '+':
        return firstValue + secondValue
      case '-':
        return firstValue - secondValue
      case '×':
        return firstValue * secondValue
      case '÷':
        return firstValue / secondValue
      case '=':
        return secondValue
      default:
        return secondValue
    }
  }

  const handleEquals = () => {
    const inputValue = parseFloat(display)

    if (previousValue !== null && operation) {
      const newValue = calculate(previousValue, inputValue, operation)
      setDisplay(String(newValue))
      setPreviousValue(null)
      setOperation(null)
      setWaitingForNewValue(true)
    }
  }

  const handleKeyPress = (key) => {
    if (!isNaN(key)) {
      inputNumber(parseInt(key))
    } else if (key === '.') {
      inputDecimal()
    } else if (key === 'Escape') {
      clear()
    } else if (key === 'Backspace') {
      backspace()
    } else if (key === 'Enter' || key === '=') {
      handleEquals()
    } else if (['+', '-', '*', '/'].includes(key)) {
      const op = key === '*' ? '×' : key === '/' ? '÷' : key
      performOperation(op)
    }
  }

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (isOpen) {
        e.preventDefault()
        handleKeyPress(e.key)
      }
    }

    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown)
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, display, previousValue, operation, waitingForNewValue])

  return (
    <>
      {/* Calculator Button */}
      <button
        onClick={() => setIsOpen(true)}
        className="fixed bottom-6 left-6 bg-primary text-white p-4 rounded-full shadow-lg hover:bg-primary/90 transition-all duration-200 hover:scale-110 z-40"
        title="آلة حاسبة"
      >
        <CalculatorIcon className="w-6 h-6" />
      </button>

      {/* Calculator Modal */}
      {isOpen && (
        <div 
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
          onClick={() => setIsOpen(false)}
        >
          <div 
            className="bg-white rounded-2xl shadow-2xl p-6 w-80 transform transition-all duration-300 scale-100 opacity-100"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-gray-800">آلة حاسبة</h3>
              <button
                onClick={() => setIsOpen(false)}
                className="text-gray-500 hover:text-gray-700 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Display */}
            <div className="bg-gray-100 rounded-lg p-4 mb-4 text-right">
              <div className="text-2xl font-bold text-gray-800 min-h-[2rem]">
                {display}
              </div>
              {operation && (
                <div className="text-sm text-gray-600 mt-1">
                  {previousValue} {operation}
                </div>
              )}
            </div>

            {/* Buttons */}
            <div className="grid grid-cols-4 gap-2">
              {/* Row 1 */}
              <button
                onClick={clear}
                className="bg-red-500 text-white py-3 rounded-lg hover:bg-red-600 transition-colors font-medium"
              >
                مسح
              </button>
              <button
                onClick={backspace}
                className="bg-orange-500 text-white py-3 rounded-lg hover:bg-orange-600 transition-colors font-medium flex items-center justify-center"
                title="حذف (Backspace)"
              >
                <Delete className="w-5 h-5" />
              </button>
              <button
                onClick={() => performOperation('÷')}
                className="bg-blue-500 text-white py-3 rounded-lg hover:bg-blue-600 transition-colors font-medium"
              >
                ÷
              </button>
              <button
                onClick={() => performOperation('×')}
                className="bg-blue-500 text-white py-3 rounded-lg hover:bg-blue-600 transition-colors font-medium"
              >
                ×
              </button>

              {/* Row 2 */}
              <button
                onClick={() => inputNumber(7)}
                className="bg-gray-200 text-gray-800 py-3 rounded-lg hover:bg-gray-300 transition-colors font-medium"
              >
                7
              </button>
              <button
                onClick={() => inputNumber(8)}
                className="bg-gray-200 text-gray-800 py-3 rounded-lg hover:bg-gray-300 transition-colors font-medium"
              >
                8
              </button>
              <button
                onClick={() => inputNumber(9)}
                className="bg-gray-200 text-gray-800 py-3 rounded-lg hover:bg-gray-300 transition-colors font-medium"
              >
                9
              </button>
              <button
                onClick={() => performOperation('-')}
                className="bg-blue-500 text-white py-3 rounded-lg hover:bg-blue-600 transition-colors font-medium"
              >
                −
              </button>

              {/* Row 3 */}
              <button
                onClick={() => inputNumber(4)}
                className="bg-gray-200 text-gray-800 py-3 rounded-lg hover:bg-gray-300 transition-colors font-medium"
              >
                4
              </button>
              <button
                onClick={() => inputNumber(5)}
                className="bg-gray-200 text-gray-800 py-3 rounded-lg hover:bg-gray-300 transition-colors font-medium"
              >
                5
              </button>
              <button
                onClick={() => inputNumber(6)}
                className="bg-gray-200 text-gray-800 py-3 rounded-lg hover:bg-gray-300 transition-colors font-medium"
              >
                6
              </button>
              <button
                onClick={() => performOperation('+')}
                className="bg-blue-500 text-white py-3 rounded-lg hover:bg-blue-600 transition-colors font-medium"
              >
                +
              </button>

              {/* Row 4 */}
              <button
                onClick={() => inputNumber(1)}
                className="bg-gray-200 text-gray-800 py-3 rounded-lg hover:bg-gray-300 transition-colors font-medium"
              >
                1
              </button>
              <button
                onClick={() => inputNumber(2)}
                className="bg-gray-200 text-gray-800 py-3 rounded-lg hover:bg-gray-300 transition-colors font-medium"
              >
                2
              </button>
              <button
                onClick={() => inputNumber(3)}
                className="bg-gray-200 text-gray-800 py-3 rounded-lg hover:bg-gray-300 transition-colors font-medium"
              >
                3
              </button>
              <button
                onClick={handleEquals}
                className="row-span-2 bg-green-500 text-white py-3 rounded-lg hover:bg-green-600 transition-colors font-medium"
              >
                =
              </button>

              {/* Row 5 */}
              <button
                onClick={() => inputNumber(0)}
                className="col-span-2 bg-gray-200 text-gray-800 py-3 rounded-lg hover:bg-gray-300 transition-colors font-medium"
              >
                0
              </button>
              <button
                onClick={inputDecimal}
                className="bg-gray-200 text-gray-800 py-3 rounded-lg hover:bg-gray-300 transition-colors font-medium"
              >
                .
              </button>
            </div>

            {/* Instructions */}
            <div className="mt-4 text-xs text-gray-500 text-center">
              يمكنك استخدام لوحة المفاتيح 
            </div>
          </div>
        </div>
      )}
    </>
  )
}