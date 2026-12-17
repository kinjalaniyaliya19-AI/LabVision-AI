import Allsights from './Allsights'
import { useEffect, useMemo, useRef, useState } from 'react'
import './AIbot.css'
import './App.css'

const initialProjects = [
  { id: 'PRJ-001', name: 'City Hospital Laboratory', client: 'City Hospital', type: 'Laboratory', date: '15 Nov 2026', status: 'In Progress', amount: 425000 },
  { id: 'PRJ-002', name: 'Research Centre Setup', client: 'Research Institute', type: 'Research Lab', date: '12 Nov 2026', status: 'Completed', amount: 680000 },
  { id: 'PRJ-003', name: 'Medical College Furniture', client: 'Medical College', type: 'Medical Lab', date: '10 Nov 2026', status: 'Pending', amount: 315000 },
  { id: 'PRJ-004', name: 'Chemical Lab Project', client: 'ABC Industries', type: 'Chemical Lab', date: '08 Nov 2026', status: 'In Progress', amount: 520000 },
]

const initialProducts = [
  { id: 'PRD-001', name: 'Fume Hood', category: 'Safety Equipment', size: '120 × 75 × 240 cm', price: 85000, stock: 12 },
  { id: 'PRD-002', name: 'Laboratory Workbench', category: 'Workbench', size: '180 × 75 × 90 cm', price: 32000, stock: 24 },
  { id: 'PRD-003', name: 'Wall Storage Cabinet', category: 'Storage', size: '90 × 35 × 60 cm', price: 18000, stock: 8 },
  { id: 'PRD-004', name: 'Sink Unit', category: 'Utility', size: '120 × 60 × 90 cm', price: 27000, stock: 3 },
  { id: 'PRD-005', name: 'Reagent Rack', category: 'Storage', size: '100 × 30 × 80 cm', price: 9500, stock: 16 },
]

const initialCustomers = [
  { id: 'CUS-001', name: 'City Hospital', email: 'purchase@cityhospital.com', phone: '+91 98765 43210', projects: 4 },
  { id: 'CUS-002', name: 'Research Institute', email: 'admin@research.org', phone: '+91 98765 12345', projects: 2 },
  { id: 'CUS-003', name: 'ABC Industries', email: 'contact@abc.com', phone: '+91 98765 67890', projects: 3 },
]

const initialQuotes = [
  { id: 'QT-001', customer: 'City Hospital', date: '15 Nov 2026', amount: 125000, status: 'Pending' },
  { id: 'QT-002', customer: 'Research Institute', date: '12 Nov 2026', amount: 285000, status: 'Approved' },
  { id: 'QT-003', customer: 'ABC Industries', date: '10 Nov 2026', amount: 95000, status: 'Draft' },
]

const menuGroups = [
  {
    title: 'WORKSPACE',
    items: [
      { name: 'Overview', icon: '⌂' },
      { name: 'Design Analysis', icon: '◈' },
      { name: 'File Upload', icon: '⇧' },
      { name: 'AI Insights', icon: '✦' }
    ]
  },
  {
    title: 'MANAGEMENT',
    items: [
      { name: 'Products', icon: '▦' },
      { name: 'Inventory', icon: '▤' },
      { name: 'Pricing & Estimation', icon: '₹' }
    ]
  },
  {
    title: 'BUSINESS',
    items: [
      { name: 'Quotations', icon: '▧' },
      { name: 'Customers', icon: '♙' },
      { name: 'Reports', icon: '▥' }
    ]
  },
]

const money = (value) => '₹' + Number(value || 0).toLocaleString('en-IN')
const today = () => new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || `http://${window.location.hostname}:8000`
const apiFetch = (url, options = {}) => fetch(url, { ...options, credentials: 'include' })

function DashboardApp({ user, onLogout }) {
  const [theme, setTheme] = useState('dark')
  const [activePage, setActivePage] = useState('Overview')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [projects, setProjects] = useState([])
  const [products, setProducts] = useState([])
  const [customers, setCustomers] = useState([])
  const [quotes, setQuotes] = useState([])
  const [modal, setModal] = useState('')
  const [selectedFile, setSelectedFile] = useState(null)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [analysisResult, setAnalysisResult] = useState(null)
  const [analysisError, setAnalysisError] = useState('')
  const [analysisId, setAnalysisId] = useState('')
  const [analysisFileName, setAnalysisFileName] = useState('')
  const [notice, setNotice] = useState('')
  const [chats, setChats] = useState([])
  const [activeChatId, setActiveChatId] = useState('')
  const [chatMessages, setChatMessages] = useState([])
  const [chatInput, setChatInput] = useState('')
  const [chatLoading, setChatLoading] = useState(false)
  const [chatListLoading, setChatListLoading] = useState(false)
  const [chatError, setChatError] = useState('')
  const [isCreatingOffer, setIsCreatingOffer] = useState(false)
  const [offerBuilderOpen, setOfferBuilderOpen] = useState(false)
  const chatEndRef = useRef(null)
  const [filter, setFilter] = useState('All')
  const [estimate, setEstimate] = useState({ product: 'Fume Hood', quantity: 1, price: 85000 })
  const [projectForm, setProjectForm] = useState({ name: '', client: '', type: 'Laboratory', amount: '' })
  const [editingProject, setEditingProject] = useState(null)
  const [productForm, setProductForm] = useState({ name: '', category: 'Workbench', size: '', price: '', stock: '' })
  const [customerForm, setCustomerForm] = useState({ name: '', email: '', phone: '' })
  const [quoteForm, setQuoteForm] = useState({ customer: '', amount: '' })
  const fileInput = useRef(null)

  const showNotice = (message) => {
    setNotice(message)
    window.setTimeout(() => setNotice(''), 3000)
  }

  const navigate = (page) => {
    setActivePage(page)
    setSidebarOpen(false)
    setSearch('')
    setFilter('All')
  }

  // --------------------------------------------------
  // CHAT FUNCTIONS
  // --------------------------------------------------

  const loadChats = async () => {
    setChatListLoading(true)

    try {
      const response = await apiFetch(`${API_BASE_URL}/api/chats`)
      const data = await response.json()

      if (!response.ok || !data.success) {
        throw new Error(data.detail || 'Could not load chat history.')
      }

      setChats(data.chats || [])

    } catch (error) {
      setChatError(error.message || 'Could not connect to the chatbot backend.')
    } finally {
      setChatListLoading(false)
    }
  }

  const openChat = async (chatId) => {
    setChatError('')
    setChatLoading(true)

    try {
      const response = await apiFetch(`${API_BASE_URL}/api/chats/${chatId}`)
      const data = await response.json()

      if (!response.ok || !data.success) {
        throw new Error(data.detail || 'Could not open this chat.')
      }

      setActiveChatId(chatId)
      setChatMessages(data.messages || [])

    } catch (error) {
      setChatError(error.message || 'Could not open this chat.')
    } finally {
      setChatLoading(false)
    }
  }

  const createNewChat = async () => {
    setChatError('')

    try {
      const response = await apiFetch(`${API_BASE_URL}/api/chats`, {
        method: 'POST'
      })

      const data = await response.json()

      if (!response.ok || !data.success) {
        throw new Error(data.detail || 'Could not create a new chat.')
      }

      const newChat = data.chat

      setChats(current => [newChat, ...current])
      setActiveChatId(newChat.id)
      setChatMessages([])
      setChatInput('')
      setActivePage('AI Assistant')

    } catch (error) {
      setChatError(error.message || 'Could not create a new chat.')
    }
  }

  const sendChatMessage = async (event) => {
    event.preventDefault()

    const message = chatInput.trim()

    if (!message || chatLoading || chatListLoading) return

    let chatId = activeChatId

    setChatError('')
    setChatInput('')

    try {
      if (!chatId) {
        const createResponse = await apiFetch(`${API_BASE_URL}/api/chats`, {
          method: 'POST'
        })

        const createData = await createResponse.json()

        if (!createResponse.ok || !createData.success) {
          throw new Error(createData.detail || 'Could not create a conversation.')
        }

        chatId = createData.chat.id
        setActiveChatId(chatId)
      }

      const optimisticMessage = {
        id: `local-${Date.now()}`,
        role: 'user',
        content: message
      }

      setChatMessages(current => [...current, optimisticMessage])
      setChatLoading(true)

      const response = await apiFetch(`${API_BASE_URL}/api/chats/${chatId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message })
      })

      const data = await response.json()

      if (!response.ok || !data.success) {
        throw new Error(data.detail || 'The AI could not respond.')
      }

      setChatMessages(current => [
        ...current.filter(item => item.id !== optimisticMessage.id),
        data.user_message,
        data.assistant_message
      ])

      await loadChats()

    } catch (error) {
      setChatError(error.message || 'Could not send your message.')

      if (chatId) {
        try {
          const historyResponse = await apiFetch(`${API_BASE_URL}/api/chats/${chatId}`)
          const historyData = await historyResponse.json()

          if (historyResponse.ok && historyData.success) {
            setChatMessages(historyData.messages || [])
          }
        } catch {
          // Keep existing messages visible.
        }
      }

    } finally {
      setChatLoading(false)
    }
  }

  const renameChat = async (chat) => {
    const title = window.prompt(
      'Enter a new chat name:',
      chat.title || 'New Chat'
    )

    if (title === null || !title.trim()) return

    try {
      const response = await apiFetch(`${API_BASE_URL}/api/chats/${chat.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: title.trim() })
      })

      const data = await response.json()

      if (!response.ok || !data.success) {
        throw new Error(data.detail || 'Could not rename chat.')
      }

      setChats(current =>
        current.map(item => item.id === chat.id ? data.chat : item)
      )

    } catch (error) {
      setChatError(error.message || 'Could not rename chat.')
    }
  }

  const removeChat = async (chat) => {
    if (!window.confirm(`Delete "${chat.title}"? This conversation will be permanently deleted.`)) {
      return
    }

    try {
      const response = await apiFetch(`${API_BASE_URL}/api/chats/${chat.id}`, {
        method: 'DELETE'
      })

      const data = await response.json()

      if (!response.ok || !data.success) {
        throw new Error(data.detail || 'Could not delete chat.')
      }

      setChats(current => current.filter(item => item.id !== chat.id))

      if (activeChatId === chat.id) {
        setActiveChatId('')
        setChatMessages([])
      }

    } catch (error) {
      setChatError(error.message || 'Could not delete chat.')
    }
  }

  // --------------------------------------------------
  // LOAD DATABASE RECORDS
  // --------------------------------------------------

  useEffect(() => {
    const loadProjects = async () => {
      try {
        const response = await apiFetch(`${API_BASE_URL}/api/projects`)

        if (!response.ok) {
          throw new Error('Could not load projects from the database.')
        }

        const data = await response.json()
        setProjects(Array.isArray(data) ? data : [])

      } catch (error) {
        showNotice(error.message || 'Could not connect to the project database.')
      }
    }

    loadProjects()
  }, [])

  useEffect(() => {
    const loadProducts = async () => {
      try {
        const response = await apiFetch(`${API_BASE_URL}/api/products`)

        if (!response.ok) {
          throw new Error('Could not load products from the database.')
        }

        const data = await response.json()
        setProducts(Array.isArray(data) ? data : [])

      } catch (error) {
        showNotice(error.message || 'Could not connect to the product database.')
      }
    }

    loadProducts()
  }, [])

  useEffect(() => {
    const loadBusinessRecords = async () => {
      try {
        const customerResponse = await apiFetch(`${API_BASE_URL}/api/customers`)
        if (!customerResponse.ok) {
          throw new Error('Could not load customers from the database.')
        }
        const customerData = await customerResponse.json()
        setCustomers(Array.isArray(customerData) ? customerData : [])

        if (user.role === 'admin') {
          const quotationResponse = await apiFetch(`${API_BASE_URL}/api/quotations`)
          if (!quotationResponse.ok) {
            throw new Error('Could not load quotations from the database.')
          }
          const quotationData = await quotationResponse.json()
          setQuotes(Array.isArray(quotationData) ? quotationData : [])
        } else {
          setQuotes([])
        }

      } catch (error) {
        showNotice(error.message || 'Could not load customer and quotation records.')
      }
    }

    loadBusinessRecords()
  }, [user.role])

  // Load the latest saved PDF analysis from SQLite.
  useEffect(() => {
    const loadLatestAnalysis = async () => {
      try {
        const response = await apiFetch(`${API_BASE_URL}/api/analyses/latest`)
        const data = await response.json()

        if (!response.ok || !data.success) {
          throw new Error(data.detail || 'Could not load previous analysis.')
        }

        if (data.analysis) {
          const saved = data.analysis
          const savedResult = saved.result?.analysis || saved.result

          setAnalysisId(saved.id)
          setAnalysisFileName(saved.file_name || '')
          setAnalysisResult(savedResult || null)

        } else {
          setAnalysisId('')
          setAnalysisFileName('')
          setAnalysisResult(null)
        }

      } catch (error) {
        console.error('Analysis history loading failed:', error)
      }
    }

    loadLatestAnalysis()
  }, [])

  useEffect(() => {
    if (activePage === 'AI Assistant') {
      loadChats()
    }
  }, [activePage])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'end'
    })
  }, [chatMessages, chatLoading])

  // --------------------------------------------------
  // FILTERS AND DASHBOARD CALCULATIONS
  // --------------------------------------------------

  const filteredProjects = useMemo(() =>
    projects.filter(p =>
      `${p.name} ${p.client} ${p.id} ${p.status}`
        .toLowerCase()
        .includes(search.toLowerCase())
    ),
    [projects, search]
  )

  const filteredProducts = useMemo(() =>
    products.filter(p =>
      `${p.name} ${p.category} ${p.id}`
        .toLowerCase()
        .includes(search.toLowerCase())
    ),
    [products, search]
  )

  const filteredCustomers = useMemo(() =>
    customers.filter(p =>
      `${p.name} ${p.email} ${p.phone}`
        .toLowerCase()
        .includes(search.toLowerCase())
    ),
    [customers, search]
  )

  const filteredQuotes = useMemo(() =>
    quotes.filter(p =>
      `${p.id} ${p.customer} ${p.status}`
        .toLowerCase()
        .includes(search.toLowerCase())
    ),
    [quotes, search]
  )

  const lowStock = products.filter(p => Number(p.stock) <= 5).length

  const totalValue = products.reduce(
    (sum, p) => sum + Number(p.price) * Number(p.stock),
    0
  )

  const chartMonths = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
  ]

  const currentYear = new Date().getFullYear()

  const monthlyProjectValues = chartMonths.map((month, monthIndex) => {
    const amount = projects.reduce((total, project) => {
      const projectDate = new Date(project.date)

      if (Number.isNaN(projectDate.getTime())) return total

      return projectDate.getFullYear() === currentYear &&
        projectDate.getMonth() === monthIndex
        ? total + Number(project.amount || 0)
        : total
    }, 0)

    return { month, amount }
  })

  const maxMonthlyProjectValue = Math.max(
    ...monthlyProjectValues.map(item => item.amount),
    0
  )

  // --------------------------------------------------
  // PROJECT FUNCTIONS
  // --------------------------------------------------

  const closeModal = () => {
    setModal('')
    setEditingProject(null)
    setProjectForm({
      name: '',
      client: '',
      type: 'Laboratory',
      amount: ''
    })
  }

  const openEditProject = (project) => {
    setEditingProject(project)

    setProjectForm({
      name: project.name || '',
      client: project.client || '',
      type: project.type || 'Laboratory',
      amount: project.amount ?? ''
    })

    setModal('project')
  }

  const addProject = async (e) => {
    e.preventDefault()

    if (!projectForm.name.trim() || !projectForm.client.trim()) return

    const isEditing = Boolean(editingProject)

    const projectData = {
      name: projectForm.name.trim(),
      client: projectForm.client.trim(),
      type: projectForm.type,
      date: editingProject?.date || today(),
      status: editingProject?.status || 'Pending',
      amount: Number(projectForm.amount) || 0
    }

    try {
      const url = isEditing
        ? `${API_BASE_URL}/api/projects/${editingProject.id}`
        : `${API_BASE_URL}/api/projects`

      const response = await apiFetch(url, {
        method: isEditing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(projectData)
      })

      const savedProject = await response.json()

      if (!response.ok) {
        throw new Error(savedProject.detail || 'Project could not be saved.')
      }

      if (isEditing) {
        setProjects(current =>
          current.map(item =>
            item.id === editingProject.id ? savedProject : item
          )
        )
      } else {
        setProjects(current => [savedProject, ...current])
      }

      setProjectForm({
        name: '',
        client: '',
        type: 'Laboratory',
        amount: ''
      })

      setEditingProject(null)
      setModal('')

      showNotice(
        isEditing
          ? 'Project updated successfully in the database.'
          : 'Project saved permanently in the database.'
      )

    } catch (error) {
      showNotice(error.message || 'Project could not be saved. Check that the backend is running.')
    }
  }

  const deleteProject = async (project) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${project.name}"?`
    )

    if (!confirmed) return

    try {
      const response = await apiFetch(
        `${API_BASE_URL}/api/projects/${project.id}`,
        { method: 'DELETE' }
      )

      const responseText = await response.text()

      let result = {}

      try {
        result = responseText ? JSON.parse(responseText) : {}
      } catch {
        result = {}
      }

      if (!response.ok) {
        throw new Error(result.detail || 'Project could not be deleted.')
      }

      setProjects(current =>
        current.filter(item => item.id !== project.id)
      )

      showNotice('Project deleted permanently from the database.')

    } catch (error) {
      showNotice(error.message || 'Project could not be deleted. Check that the backend is running.')
    }
  }

  // --------------------------------------------------
  // PRODUCT FUNCTIONS
  // --------------------------------------------------

  const addProduct = async (e) => {
    e.preventDefault()

    if (!productForm.name.trim()) return

    const productData = {
      name: productForm.name.trim(),
      category: productForm.category,
      size: productForm.size.trim(),
      price: Number(productForm.price) || 0,
      stock: Number(productForm.stock) || 0
    }

    try {
      const response = await apiFetch(`${API_BASE_URL}/api/products`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(productData)
      })

      const savedProduct = await response.json()

      if (!response.ok) {
        throw new Error(savedProduct.detail || 'Product could not be saved.')
      }

      setProducts(current => [
        savedProduct,
        ...current.filter(item => item.id !== savedProduct.id)
      ])

      setProductForm({
        name: '',
        category: 'Workbench',
        size: '',
        price: '',
        stock: ''
      })

      setModal('')
      showNotice('Product saved permanently in the database.')

    } catch (error) {
      showNotice(error.message || 'Product could not be saved. Check that the backend is running.')
    }
  }

  // --------------------------------------------------
  // CUSTOMER FUNCTIONS
  // --------------------------------------------------

  const addCustomer = async (e) => {
    e.preventDefault()

    if (!customerForm.name.trim()) return

    const customerData = {
      name: customerForm.name.trim(),
      email: customerForm.email.trim(),
      phone: customerForm.phone.trim(),
      projects: 0
    }

    try {
      const response = await apiFetch(`${API_BASE_URL}/api/customers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(customerData)
      })

      const savedCustomer = await response.json()

      if (!response.ok) {
        throw new Error(savedCustomer.detail || 'Customer could not be saved.')
      }

      setCustomers(current => [savedCustomer, ...current])

      setCustomerForm({
        name: '',
        email: '',
        phone: ''
      })

      setModal('')
      showNotice('Customer saved permanently in the database.')

    } catch (error) {
      showNotice(error.message || 'Customer could not be saved. Check that the backend is running.')
    }
  }

  // --------------------------------------------------
  // QUOTATION FUNCTIONS
  // --------------------------------------------------

  const addQuote = async (e) => {
    e.preventDefault()

    if (!quoteForm.customer.trim()) return

    const quotationData = {
      customer: quoteForm.customer.trim(),
      date: today(),
      amount: Number(quoteForm.amount) || 0,
      status: 'Draft'
    }

    try {
      const response = await apiFetch(`${API_BASE_URL}/api/quotations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(quotationData)
      })

      const savedQuotation = await response.json()

      if (!response.ok) {
        throw new Error(savedQuotation.detail || 'Quotation could not be saved.')
      }

      setQuotes(current => [savedQuotation, ...current])

      setQuoteForm({
        customer: '',
        amount: ''
      })

      setModal('')
      showNotice('Quotation saved permanently in the database.')

    } catch (error) {
      showNotice(error.message || 'Quotation could not be saved. Check that the backend is running.')
    }
  }

  const updateQuoteStatus = async (quotation, status) => {
    try {
      const response = await apiFetch(
        `${API_BASE_URL}/api/quotations/${quotation.id}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status })
        }
      )

      const savedQuotation = await response.json()

      if (!response.ok) {
        throw new Error(savedQuotation.detail || 'Quotation status could not be updated.')
      }

      setQuotes(current =>
        current.map(item =>
          item.id === quotation.id ? savedQuotation : item
        )
      )

    } catch (error) {
      showNotice(error.message || 'Quotation status could not be updated.')
    }
  }

  // --------------------------------------------------
  // PDF FILE UPLOAD AND ANALYSIS
  // --------------------------------------------------

  const handleFile = async (file) => {
    if (!file) return

    const allowed = [
      'pdf', 'dxf', 'dwg', 'xlsx',
      'xls', 'csv', 'png', 'jpg', 'jpeg'
    ]

    const ext = file.name.split('.').pop().toLowerCase()

    if (!allowed.includes(ext)) {
      showNotice('Please select a supported file format')
      return
    }

    setSelectedFile(file)
    setAnalysisFileName(file.name)
    setAnalysisResult(null)
    setAnalysisId('')
    setAnalysisError('')
    setActivePage('File Upload')

    if (ext !== 'pdf') {
      showNotice('File selected. AI analysis currently supports PDF files only.')
      return
    }

    const formData = new FormData()
    formData.append('file', file)

    try {
      setIsAnalyzing(true)

      const response = await apiFetch(`${API_BASE_URL}/api/analyze`, {
        method: 'POST',
        body: formData
      })

      const data = await response.json()

      if (!response.ok || !data.success) {
        throw new Error(
          data.detail || data.message || 'PDF analysis failed.'
        )
      }

      const extractedAnalysis =
        data.result?.analysis || data.result

      if (
        !extractedAnalysis ||
        !Array.isArray(extractedAnalysis.furniture_items)
      ) {
        throw new Error('AI returned an invalid furniture analysis.')
      }

      if (!data.analysis_id) {
        throw new Error('Analysis was returned but database confirmation is missing.')
      }

      setAnalysisId(data.analysis_id)
      setAnalysisFileName(data.file?.name || file.name)
      setAnalysisResult(extractedAnalysis)

      showNotice(
        `PDF analyzed successfully! ${data.saved_items} furniture items saved permanently.`
      )

    } catch (error) {
      setAnalysisError(error.message || 'Could not connect to the backend.')
      showNotice(error.message || 'PDF analysis failed.')

    } finally {
      setIsAnalyzing(false)
    }
  }

  // --------------------------------------------------
  // EXCEL OFFER GENERATOR
  // --------------------------------------------------

  const createNewExcelOffer = async (offerData) => {
    setIsCreatingOffer(true)

    try {
      const response = await apiFetch(`${API_BASE_URL}/api/offers/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(offerData),
      })

      if (!response.ok) {
        let message = 'Could not generate the Excel offer.'
        try {
          const errorData = await response.json()
          message = errorData.detail || message
        } catch (_) {}
        throw new Error(message)
      }

      const fileBlob = await response.blob()
      const fileUrl = window.URL.createObjectURL(fileBlob)
      const link = document.createElement('a')
      link.href = fileUrl
      link.download = `LabVision_Offer_${new Date().toISOString().slice(0, 10)}.xlsx`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(fileUrl)

      // Reload saved quotations so the newly generated offer appears immediately.
      const quotationResponse = await apiFetch(`${API_BASE_URL}/api/quotations`)
      if (!quotationResponse.ok) {
        throw new Error('Offer was downloaded, but quotation records could not be refreshed.')
      }
      const quotationData = await quotationResponse.json()
      setQuotes(Array.isArray(quotationData) ? quotationData : [])

      setOfferBuilderOpen(false)
      showNotice('Excel offer generated and saved in Quotation Records.')
    } catch (error) {
      showNotice(error.message || 'Could not generate the Excel offer.')
    } finally {
      setIsCreatingOffer(false)
    }
  }

  const downloadSavedOffer = async (quotation) => {
    if (!quotation?.offer_number) return

    try {
      const response = await apiFetch(
        `${API_BASE_URL}/api/offers/${encodeURIComponent(quotation.offer_number)}/download`
      )

      if (!response.ok) {
        let message = 'Could not download the saved Excel offer.'
        try {
          const errorData = await response.json()
          message = errorData.detail || message
        } catch (_) {}
        throw new Error(message)
      }

      const fileBlob = await response.blob()
      const fileUrl = window.URL.createObjectURL(fileBlob)
      const link = document.createElement('a')
      link.href = fileUrl
      link.download = `LabVision_${quotation.offer_number}.xlsx`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(fileUrl)
    } catch (error) {
      showNotice(error.message || 'Could not download the saved Excel offer.')
    }
  }

  // --------------------------------------------------
  // CSV EXPORT
  // --------------------------------------------------

  const exportCSV = (rows, filename) => {
    if (!rows.length) {
      return showNotice('No records to export')
    }

    const keys = Object.keys(rows[0])

    const csv = [
      keys.join(','),
      ...rows.map(row =>
        keys.map(key =>
          `"${String(row[key] ?? '').replaceAll('"', '""')}"`
        ).join(',')
      )
    ].join('\n')

    const url = URL.createObjectURL(
      new Blob([csv], { type: 'text/csv' })
    )

    const link = document.createElement('a')
    link.href = url
    link.download = filename
    link.click()

    URL.revokeObjectURL(url)

    showNotice('CSV report downloaded')
  }

  const pageTitle = activePage === 'Overview'
    ? 'Dashboard'
    : activePage

  const visibleMenuGroups = menuGroups
    .map(group => ({
      ...group,
      items: group.items.filter(item =>
        user.role === 'admin' || !['AI Insights', 'Pricing & Estimation', 'Quotations', 'Reports'].includes(item.name)
      )
    }))
    .filter(group => group.items.length > 0)

  // --------------------------------------------------
  // MAIN UI
  // --------------------------------------------------

  return (
    <div className={`app-shell ${theme}`}>

      <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>

        <div className="brand">
          <div className="brand-logo">L<span>+</span></div>

          <div>
            <h2>LabVision<span> AI</span></h2>
            <small>SMART ERP PLATFORM</small>
          </div>

          <button
            className="mobile-close"
            onClick={() => setSidebarOpen(false)}
          >
            ×
          </button>
        </div>

        <div className="workspace-switch">
          <div className="workspace-avatar">LC</div>
          <div>
            <strong>LabCare Furniture</strong>
            <small>Business Workspace</small>
          </div>
          <span className="switch-arrow">⌄</span>
        </div>

        <nav className="side-navigation">
          {visibleMenuGroups.map(group => (
            <div className="nav-group" key={group.title}>
              <p className="nav-heading">{group.title}</p>

              {group.items.map(item => (
                <button
                  key={item.name}
                  className={`nav-item ${activePage === item.name ? 'active' : ''}`}
                  onClick={() => navigate(item.name)}
                >
                  <span className="nav-icon">{item.icon}</span>
                  <span>{item.name}</span>

                  {item.name === 'Inventory' && lowStock > 0 && (
                    <span className="nav-count">{lowStock}</span>
                  )}
                </button>
              ))}
            </div>
          ))}
        </nav>

        {user.role === 'admin' && (
          <div className="ai-nav-wrap">
            <button
              className={`nav-item ai-nav-item ${activePage === 'AI Assistant' ? 'active' : ''}`}
              onClick={() => navigate('AI Assistant')}
            >
              <span className="nav-icon ai-nav-icon">✦</span>
              <span>AI Assistant</span>
              <span className="ai-live-dot" />
            </button>
          </div>
        )}

        <div className="sidebar-bottom">
          <button
            className={`nav-item ${activePage === 'Settings' ? 'active' : ''}`}
            onClick={() => navigate('Settings')}
          >
            <span className="nav-icon">⚙</span>
            Settings
          </button>

          <div className="profile">
            <div className="profile-avatar">{(user.full_name || user.username || 'U').charAt(0).toUpperCase()}</div>
            <div>
              <strong>{user.full_name}</strong>
              <small>{user.role === 'admin' ? 'Admin Account' : 'Staff Account'}</small>
            </div>
            <span className="profile-more">•••</span>
          </div>
        </div>
      </aside>

      {sidebarOpen && (
        <div
          className="sidebar-overlay"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <main className="main-area">

        <header className="topbar">

          <div className="topbar-left">
            <button
              className="mobile-menu"
              onClick={() => setSidebarOpen(true)}
            >
              ☰
            </button>

            <div>
              <div className="breadcrumb">
                Workspace <span>/</span> {pageTitle}
              </div>
              <h1>{pageTitle}</h1>
            </div>
          </div>

          <div className="topbar-actions">
            <div className="global-search">
              <span>⌕</span>
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search anything..."
              />
              <kbd>⌘ K</kbd>
            </div>

            <button
              className="icon-button theme-toggle"
              title="Change theme"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            >
              {theme === 'dark' ? '☀' : '☾'}
            </button>

            <button
              className="icon-button notification-button"
              title="Notifications"
              onClick={() => showNotice('You are all caught up!')}
            >
              ♧<i />
            </button>

            <button className="top-profile" type="button" title="Log out" onClick={onLogout}>{(user.full_name || user.username || 'U').charAt(0).toUpperCase()}</button>
          </div>
        </header>

        <div className="page-content">

          {/* OVERVIEW */}

          {activePage === 'Overview' && (
            <>
              <section className="welcome-row">
                <div>
                  <p className="eyebrow">
                    {new Date().toLocaleDateString('en-IN', {
                      weekday: 'long',
                      day: '2-digit',
                      month: 'long',
                      year: 'numeric'
                    }).toUpperCase()}
                  </p>

                  <h2>
                    Welcome back, Administrator <span>✦</span>
                  </h2>

                  <p>Here is what's happening with your business today.</p>
                </div>

                

                <button
                  className="primary-button"
                  onClick={() => setModal('project')}
                >
                  ＋ New Project
                </button>
              </section>

              <section className="stats-grid">
                <StatCard
                  label="Total Projects"
                  value={projects.length}
                  change="Across all projects"
                  icon="◈"
                  color="blue"
                />

                <StatCard
                  label="Total Products"
                  value={products.length}
                  change="Product catalogue"
                  icon="▦"
                  color="purple"
                />

                <StatCard
                  label="Inventory Units"
                  value={products.reduce((a, p) => a + Number(p.stock), 0)}
                  change={`${lowStock} items need attention`}
                  icon="▤"
                  color="orange"
                />

                <StatCard
                  label="Total Quotations"
                  value={quotes.length}
                  change={`${quotes.filter(q => q.status === 'Pending').length} awaiting response`}
                  icon="▧"
                  color="green"
                />
              </section>

              <section className="overview-grid">

                <div className="panel revenue-panel">
                  <div className="panel-heading">
                    <div>
                      <h3>Business Overview</h3>
                      <p>Monthly project value · {currentYear}</p>
                    </div>
                    <span className="more-button">LIVE DATA</span>
                  </div>

                  <div className="revenue-summary">
                    <strong>
                      {money(projects.reduce((a, p) => a + Number(p.amount || 0), 0))}
                    </strong>
                    <span className="positive">Total project value</span>
                  </div>

                  <div className="bar-chart">
                    {monthlyProjectValues.map((item, i) => {
                      const height = maxMonthlyProjectValue > 0
                        ? (item.amount / maxMonthlyProjectValue) * 100
                        : 0

                      return (
                        <div
                          className="bar-column"
                          key={item.month}
                          title={`${item.month} ${currentYear}: ${money(item.amount)}`}
                        >
                          <div
                            className={`bar ${i === new Date().getMonth() ? 'bar-highlight' : ''}`}
                            style={{
                              height: `${height}%`,
                              minHeight: item.amount > 0 ? '4px' : '0'
                            }}
                          />
                          <span>{item.month}</span>
                        </div>
                      )
                    })}
                  </div>

                  <p className="chart-note">
                    Monthly values are calculated from project records saved in the database. Months without projects show zero.
                  </p>
                </div>

                <div className="panel distribution-panel">
                  <div className="panel-heading">
                    <div>
                      <h3>Project Status</h3>
                      <p>Current project distribution</p>
                    </div>
                    <span className="more-button">•••</span>
                  </div>

                  <div className="donut-wrap">
                    <div className="donut">
                      <div>
                        <strong>{projects.length}</strong>
                        <small>Projects</small>
                      </div>
                    </div>
                  </div>

                  <div className="legend">
                    <span>
                      <i className="dot dot-blue" />
                      In Progress
                      <b>{projects.filter(p => p.status === 'In Progress').length}</b>
                    </span>

                    <span>
                      <i className="dot dot-green" />
                      Completed
                      <b>{projects.filter(p => p.status === 'Completed').length}</b>
                    </span>

                    <span>
                      <i className="dot dot-orange" />
                      Pending
                      <b>{projects.filter(p => p.status === 'Pending').length}</b>
                    </span>
                  </div>
                </div>
              </section>

              <section className="panel table-panel">
                <div className="panel-heading">
                  <div>
                    <h3>Recent Projects</h3>
                    <p>Track your latest furniture projects</p>
                  </div>

                  <button
                    className="outline-button"
                    onClick={() => navigate('Design Analysis')}
                  >
                    View All Projects →
                  </button>
                </div>

                <ProjectTable
                  projects={projects.slice(0, 5)}
                  onEdit={openEditProject}
                  onDelete={deleteProject}
                />
              </section>

              <section className="quick-actions">
                <div>
                  <h3>Quick Actions</h3>
                  <p>Get things done faster</p>
                </div>

                

                <button onClick={() => navigate('File Upload')}>
                  <span>⇧</span>
                  <div>
                    <strong>Upload Design</strong>
                    <small>Upload a drawing or file</small>
                  </div>
                  <b>→</b>
                </button>

                <button onClick={() => navigate('Inventory')}>
                  <span>▤</span>
                  <div>
                    <strong>Check Inventory</strong>
                    <small>View available stock</small>
                  </div>
                  <b>→</b>
                </button>

                <button onClick={() => setModal('quote')}>
                  <span>₹</span>
                  <div>
                    <strong>Create Estimate</strong>
                    <small>Calculate project pricing</small>
                  </div>
                  <b>→</b>
                </button>
              </section>
            </>
          )}

          {/* AI INSIGHTS */}

          {activePage === 'AI Insights' && (
            <Allsights />
          )}

          {/* DESIGN ANALYSIS */}

          {activePage === 'Design Analysis' && (
            <section className="page-section">

              <PageIntro
                title="Design Analysis"
                subtitle="Review furniture designs and manage project analysis."
                action="＋ New Project"
                onAction={() => setModal('project')}
              />

              <div className="stats-grid compact-stats">
                <StatCard label="Total Projects" value={projects.length} icon="◈" color="blue" />
                <StatCard label="In Progress" value={projects.filter(p => p.status === 'In Progress').length} icon="◷" color="purple" />
                <StatCard label="Completed" value={projects.filter(p => p.status === 'Completed').length} icon="✓" color="green" />
                <StatCard label="Pending" value={projects.filter(p => p.status === 'Pending').length} icon="!" color="orange" />
              </div>

              <div className="panel table-panel">
                <div className="panel-heading">
                  <div>
                    <h3>Project Records</h3>
                    <p>Search and manage projects</p>
                  </div>

                  <button
                    className="outline-button"
                    onClick={() => exportCSV(projects, 'labcare-projects.csv')}
                  >
                    ↓ Export CSV
                  </button>
                </div>

                <ProjectTable
                  projects={filteredProjects}
                  onEdit={openEditProject}
                  onDelete={deleteProject}
                />
              </div>
            </section>
          )}

          {/* FILE UPLOAD AND AI ANALYSIS */}

          {activePage === 'File Upload' && (
            <section className="page-section">

              <PageIntro
                title="Upload Design Files"
                subtitle="Upload furniture drawings, CAD files, PDFs and Excel sheets."
              />

              <div className="upload-layout">

                <div className="panel upload-panel">

                  <div className="upload-symbol">⇧</div>

                  <h3>Upload your design files</h3>
                  <p>Choose a PDF to send it to LabVision AI for analysis.</p>

                  <input
                    ref={fileInput}
                    type="file"
                    hidden
                    accept=".pdf,.dwg,.dxf,.xlsx,.xls,.csv,.png,.jpg,.jpeg"
                    onChange={e => {
                      handleFile(e.target.files?.[0])
                      e.target.value = ''
                    }}
                  />

                  <button
                    className="primary-button"
                    disabled={isAnalyzing}
                    onClick={() => fileInput.current?.click()}
                  >
                    {isAnalyzing ? 'Analyzing PDF...' : 'Browse Files'}
                  </button>

                  <div className="supported-formats">
                    <span>PDF · AI Ready</span>
                    <span>DWG</span>
                    <span>DXF</span>
                    <span>Excel</span>
                    <span>PNG / JPG</span>
                  </div>

                  {(selectedFile || analysisFileName) && (
                    <div className="selected-file">
                      <span>▧</span>

                      <div>
                        <strong>
                          {selectedFile?.name || analysisFileName}
                        </strong>

                        <small>
                          {selectedFile
                            ? `${(selectedFile.size / 1024).toFixed(1)} KB · `
                            : ''}
                          {isAnalyzing
                            ? 'Uploading and analyzing...'
                            : analysisResult
                              ? 'Analysis saved in database'
                              : 'Selected'}
                        </small>
                      </div>

                      <button
                        onClick={() => {
                          setSelectedFile(null)
                          setAnalysisResult(null)
                          setAnalysisId('')
                          setAnalysisFileName('')
                          setAnalysisError('')
                        }}
                      >
                        ×
                      </button>
                    </div>
                  )}

                  {isAnalyzing && (
                    <div className="notice-box">
                      PDF is being sent to the backend. The local AI model is extracting furniture details. Please wait.
                    </div>
                  )}

                  {analysisError && (
                    <div className="notice-box">
                      Analysis error: {analysisError}
                    </div>
                  )}

                </div>

                <div className="panel upload-info">

                  <h3>How it works</h3>

                  <div className="process-step">
                    <span>01</span>
                    <div>
                      <strong>Upload Design</strong>
                      <p>Select a PDF specification sheet or drawing.</p>
                    </div>
                  </div>

                  <div className="process-step">
                    <span>02</span>
                    <div>
                      <strong>AI Design Processing</strong>
                      <p>FastAPI sends the PDF to the local Qwen model through the Python AI engine.</p>
                    </div>
                  </div>

                  <div className="process-step">
                    <span>03</span>
                    <div>
                      <strong>Review Results</strong>
                      <p>Check extracted furniture types, dimensions, quantities and materials.</p>
                    </div>
                  </div>

                  <div className="notice-box">
                    AI analysis is currently enabled for text-based PDF files. CAD, Excel and image analysis will be added in later modules.
                  </div>

                </div>
              </div>

              {/* AI ANALYSIS RESULTS */}

              {analysisResult && (
                <div className="panel table-panel">

                  <div className="panel-heading">

                    <div>
                      <h3>AI Analysis Results</h3>

                      <p>
                        {analysisResult.project_type || 'Furniture'} · Review these details before manufacturing
                      </p>

                      <small>
                        Analysis ID: {analysisId}
                      </small>
                    </div>

                    <span className="status status-completed">
                      Saved Successfully
                    </span>

                  </div>

                  <div className="table-scroll">
                    <table>

                      <thead>
                        <tr>
                          <th>FURNITURE NAME</th>
                          <th>WIDTH</th>
                          <th>HEIGHT</th>
                          <th>DEPTH</th>
                          <th>QUANTITY</th>
                          <th>UNIT</th>
                          <th>MATERIAL</th>
                          <th>CONFIDENCE</th>
                        </tr>
                      </thead>

                      <tbody>
                        {(analysisResult.furniture_items || []).map((item, index) => (
                          <tr key={`${item.furniture_name}-${index}`}>
                            <td>
                              <strong>{item.furniture_name || '—'}</strong>
                            </td>

                            <td>{item.width ?? '—'}</td>
                            <td>{item.height ?? '—'}</td>
                            <td>{item.depth ?? '—'}</td>
                            <td>{item.quantity ?? '—'}</td>
                            <td>{item.unit || '—'}</td>
                            <td>{item.material || '—'}</td>
                            <td>{item.confidence || 'Not provided'}</td>
                          </tr>
                        ))}
                      </tbody>

                    </table>
                  </div>

                  <div className="revenue-summary">
                    <strong>
                      {(analysisResult.furniture_items || []).reduce(
                        (total, item) => total + (Number(item.quantity) || 0),
                        0
                      )}
                    </strong>

                    <span>
                      Furniture units identified · Verify AI results before use
                    </span>
                  </div>

                  {analysisResult.additional_notes?.length > 0 && (
                    <div className="notice-box">
                      <strong>AI Notes:</strong>

                      <ul>
                        {analysisResult.additional_notes.map((note, index) => (
                          <li key={index}>{note}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                </div>
              )}

              {/* FILE PROCESSING HISTORY */}

              <div className="panel table-panel">

                <div className="panel-heading">
                  <div>
                    <h3>File Processing History</h3>
                    <p>Saved PDF analysis records</p>
                  </div>
                </div>

                {analysisFileName ? (
                  <div className="file-history">
                    <span>▧</span>

                    <strong>{analysisFileName}</strong>

                    <span className={`status ${
                      analysisResult
                        ? 'status-completed'
                        : analysisError
                          ? 'status-pending'
                          : 'status-pending'
                    }`}>
                      {isAnalyzing
                        ? 'Analyzing'
                        : analysisResult
                          ? 'Saved'
                          : analysisError
                            ? 'Failed'
                            : 'Selected'}
                    </span>
                  </div>
                ) : (
                  <EmptyState text="No files analyzed yet. Upload a design to get started." />
                )}

              </div>

            </section>
          )}

          {/* PRODUCTS */}

          {activePage === 'Products' && (
            <section className="page-section">

              <PageIntro
                title="Product Catalogue"
                subtitle="Manage furniture products, dimensions and pricing."
                action="＋ Add Product"
                onAction={() => setModal('product')}
              />

              <div className="panel table-panel">

                <div className="panel-heading">
                  <div>
                    <h3>All Products</h3>
                    <p>{products.length} products in catalogue</p>
                  </div>

                  <button
                    className="outline-button"
                    onClick={() => exportCSV(products, 'labcare-products.csv')}
                  >
                    ↓ Export CSV
                  </button>
                </div>

                <ProductTable products={filteredProducts} />

              </div>
            </section>
          )}

          {/* INVENTORY */}

          {activePage === 'Inventory' && (
            <section className="page-section">

              <PageIntro
                title="Inventory Management"
                subtitle="Monitor available furniture stock and identify low-stock items."
                action="＋ Add Product"
                onAction={() => setModal('product')}
              />

              <div className="stats-grid compact-stats">

                <StatCard
                  label="Total Units"
                  value={products.reduce((a, p) => a + Number(p.stock), 0)}
                  icon="▤"
                  color="blue"
                />

                <StatCard
                  label="Product Types"
                  value={products.length}
                  icon="▦"
                  color="purple"
                />

                <StatCard
                  label="Low Stock Items"
                  value={lowStock}
                  icon="!"
                  color="orange"
                />

                <StatCard
                  label="Stock Value"
                  value={money(totalValue)}
                  icon="₹"
                  color="green"
                />

              </div>

              <div className="panel table-panel">

                <div className="panel-heading">
                  <div>
                    <h3>Stock Overview</h3>
                    <p>Current inventory records</p>
                  </div>

                  <button
                    className="outline-button"
                    onClick={() => exportCSV(products, 'labcare-inventory.csv')}
                  >
                    ↓ Export CSV
                  </button>
                </div>

                <ProductTable products={filteredProducts} inventory />

              </div>
            </section>
          )}

          {/* PRICING AND ESTIMATION */}

          {activePage === 'Pricing & Estimation' && (
            <section className="page-section">

              <PageIntro
                title="Pricing & Estimation"
                subtitle="Calculate furniture costs using product catalogue prices."
              />

              <div className="estimate-layout">

                <div className="panel form-panel">

                  <h3>Estimate Calculator</h3>
                  <p className="muted">
                    Select a product and enter the required quantity.
                  </p>

                  <label>Product</label>

                  <select
                    value={estimate.product}
                    onChange={e => {
                      const p = products.find(x => x.name === e.target.value)

                      setEstimate({
                        ...estimate,
                        product: e.target.value,
                        price: p?.price || 0
                      })
                    }}
                  >
                    {products.map(p => (
                      <option key={p.id}>{p.name}</option>
                    ))}
                  </select>

                  <label>Quantity</label>

                  <input
                    type="number"
                    min="1"
                    value={estimate.quantity}
                    onChange={e =>
                      setEstimate({
                        ...estimate,
                        quantity: Math.max(1, Number(e.target.value))
                      })
                    }
                  />

                  <label>Unit Price (₹)</label>

                  <input
                    type="number"
                    min="0"
                    value={estimate.price}
                    onChange={e =>
                      setEstimate({
                        ...estimate,
                        price: Number(e.target.value)
                      })
                    }
                  />

                  <div className="estimate-result">
                    <span>Estimated Total</span>
                    <strong>{money(estimate.price * estimate.quantity)}</strong>
                    <small>
                      {estimate.quantity} × {money(estimate.price)}
                    </small>
                  </div>

                  <button
                    className="primary-button full-button"
                    onClick={() => {
                      setQuoteForm({
                        customer: '',
                        amount: String(estimate.price * estimate.quantity)
                      })
                      setModal('quote')
                    }}
                  >
                    Create Quotation →
                  </button>

                </div>

                <div className="panel estimate-note">
                  <div className="estimate-icon">₹</div>
                  <h3>Smart Pricing</h3>

                  <p>
                    Use your company-approved product catalogue prices to prepare estimates. Dimensions and custom pricing rules can be connected to the backend later.
                  </p>

                  <div className="notice-box">
                    The calculator uses the entered unit price. Taxes, discounts and custom dimensions are not included yet.
                  </div>
                </div>

              </div>
            </section>
          )}

          {/* QUOTATIONS */}

          {activePage === 'Quotations' && (
            <section className="page-section">

              <PageIntro
                title="Offers & Quotations"
                subtitle="Build a furniture offer with editable dimensions, component quantities and approved rates."
                action={isCreatingOffer ? 'Generating Excel...' : '＋ Create New Offer'}
                onAction={() => setOfferBuilderOpen(true)}
              />

              <div className="panel table-panel">

                <div className="panel-heading">
                  <div>
                    <h3>Quotation Records</h3>
                    <p>{quotes.length} quotation records</p>
                  </div>

                  <button
                    className="outline-button"
                    onClick={() => exportCSV(quotes, 'labcare-quotations.csv')}
                  >
                    ↓ Export CSV
                  </button>
                </div>

                <QuoteTable
                  quotes={filteredQuotes}
                  onStatusChange={updateQuoteStatus}
                  onDownload={downloadSavedOffer}
                />

              </div>

              <div className="panel" style={{ marginTop: 18, padding: 20 }}>
                <h3>Excel Offer Generator</h3>

                <p className="muted">
                  Create an offer by selecting furniture, editing its L/W/D/H dimensions, and adding or adjusting component quantities and rates. Bench worktop area and raceway length update from the entered dimensions; all rates remain editable.
                </p>
              </div>

            </section>
          )}

          {/* CUSTOMERS */}

          {activePage === 'Customers' && (
            <section className="page-section">

              <PageIntro
                title="Customers"
                subtitle="Manage your customer details and business relationships."
                action="＋ Add Customer"
                onAction={() => setModal('customer')}
              />

              <div className="panel table-panel">

                <div className="panel-heading">
                  <div>
                    <h3>Customer Directory</h3>
                    <p>{customers.length} registered customers</p>
                  </div>

                  <button
                    className="outline-button"
                    onClick={() => exportCSV(customers, 'labcare-customers.csv')}
                  >
                    ↓ Export CSV
                  </button>
                </div>

                <CustomerTable customers={filteredCustomers} />

              </div>
            </section>
          )}

          {/* REPORTS */}

          {activePage === 'Reports' && (
            <section className="page-section">

              <PageIntro
                title="Reports & Analytics"
                subtitle="Get a summary of projects, products and business activity."
              />

              <div className="stats-grid compact-stats">

                <StatCard
                  label="Project Value"
                  value={money(projects.reduce((a, p) => a + Number(p.amount || 0), 0))}
                  icon="₹"
                  color="blue"
                />

                <StatCard
                  label="Products"
                  value={products.length}
                  icon="▦"
                  color="purple"
                />

                <StatCard
                  label="Customers"
                  value={customers.length}
                  icon="♙"
                  color="green"
                />

                <StatCard
                  label="Quotations"
                  value={quotes.length}
                  icon="▧"
                  color="orange"
                />

              </div>

              <div className="panel report-panel">

                <div className="panel-heading">
                  <div>
                    <h3>Export Business Data</h3>
                    <p>Download the current records as CSV files.</p>
                  </div>
                </div>

                <div className="report-actions">
                  <button onClick={() => exportCSV(projects, 'projects.csv')}>↓ Projects CSV</button>
                  <button onClick={() => exportCSV(products, 'products.csv')}>↓ Products CSV</button>
                  <button onClick={() => exportCSV(customers, 'customers.csv')}>↓ Customers CSV</button>
                  <button onClick={() => exportCSV(quotes, 'quotations.csv')}>↓ Quotations CSV</button>
                </div>

              </div>
            </section>
          )}

          {/* AI ASSISTANT */}

          {activePage === 'AI Assistant' && (
            <section className="chat-workspace">

              <aside className="chat-history-panel">

                <div className="chat-history-heading">
                  <div>
                    <span className="chat-kicker">YOUR WORKSPACE</span>
                    <h2>Conversations</h2>
                  </div>

                  <button
                    className="chat-new-button"
                    onClick={createNewChat}
                    title="Start a new chat"
                  >
                    ＋
                  </button>
                </div>

                <button
                  className="chat-new-wide"
                  onClick={createNewChat}
                >
                  <span>＋</span> New Chat
                </button>

                <div className="chat-history-list">

                  {chatListLoading && (
                    <p className="chat-muted">Loading conversations...</p>
                  )}

                  {!chatListLoading && chats.length === 0 && (
                    <p className="chat-muted">
                      Your conversations will appear here.
                    </p>
                  )}

                  {chats.map(chat => (
                    <div
                      className={`chat-history-item ${activeChatId === chat.id ? 'selected' : ''}`}
                      key={chat.id}
                    >
                      <button
                        className="chat-history-open"
                        onClick={() => openChat(chat.id)}
                      >
                        <span className="chat-history-icon">◷</span>
                        <span className="chat-history-title">
                          {chat.title || 'New Chat'}
                        </span>
                      </button>

                      <div className="chat-history-actions">
                        <button
                          title="Rename conversation"
                          onClick={() => renameChat(chat)}
                        >
                          ✎
                        </button>

                        <button
                          title="Delete conversation"
                          onClick={() => removeChat(chat)}
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  ))}

                </div>

                <div className="chat-history-footer">
                  <span className="chat-status-dot" />
                  Local AI · Ollama
                </div>

              </aside>

              <div className="chat-main-panel">

                <div className="chat-topline">
                  <div className="chat-assistant-avatar">✦</div>

                  <div>
                    <h2>LabVision AI Assistant</h2>
                    <p>
                      <span className="chat-status-dot" />
                      Ready to help with your work
                    </p>
                  </div>

                  <span className="chat-model-label">
                    Qwen 2.5 · Local
                  </span>
                </div>

                <div className="chat-message-area">

                  {chatMessages.length === 0 && !chatLoading && (
                    <div className="chat-welcome">

                      <div className="chat-welcome-mark">✦</div>

                      <h2>How can I help you today?</h2>

                      <p>
                        Ask about laboratory furniture, dimensions, inventory calculations, quotations, or anything else.
                      </p>

                      <div className="chat-suggestions">

                        <button
                          onClick={() => setChatInput('Explain the purpose of a fume hood in a laboratory.')}
                        >
                          <span>⌕</span>
                          <strong>Laboratory furniture</strong>
                          <small>Explain equipment and its uses</small>
                        </button>

                        <button
                          onClick={() => setChatInput('How do I calculate stock shortage for a project?')}
                        >
                          <span>▤</span>
                          <strong>Inventory planning</strong>
                          <small>Understand shortage and excess</small>
                        </button>

                        <button
                          onClick={() => setChatInput('Help me calculate a furniture quotation.')}
                        >
                          <span>₹</span>
                          <strong>Pricing & quotation</strong>
                          <small>Work through a cost calculation</small>
                        </button>

                      </div>
                    </div>
                  )}

                  {chatMessages.map(message => (
                    <div
                      className={`chat-message-row ${message.role === 'user' ? 'user-message-row' : 'assistant-message-row'}`}
                      key={message.id}
                    >

                      {message.role === 'assistant' && (
                        <div className="chat-message-avatar">✦</div>
                      )}

                      <div
                        className={`chat-bubble ${message.role === 'user' ? 'user-bubble' : 'assistant-bubble'}`}
                      >
                        <div className="chat-message-role">
                          {message.role === 'user' ? 'You' : 'LabVision AI'}
                        </div>

                        <div className="chat-message-content">
                          {message.content}
                        </div>
                      </div>

                      {message.role === 'user' && (
                        <div className="chat-user-avatar">A</div>
                      )}

                    </div>
                  ))}

                  {chatLoading && (
                    <div className="chat-message-row assistant-message-row">
                      <div className="chat-message-avatar">✦</div>

                      <div className="chat-bubble assistant-bubble">
                        <div className="chat-message-role">LabVision AI</div>

                        <div className="chat-typing">
                          <i /><i /><i />
                          <span>Thinking...</span>
                        </div>
                      </div>
                    </div>
                  )}

                  <div ref={chatEndRef} />

                </div>

                {chatError && (
                  <div className="chat-error-message">
                    {chatError}
                  </div>
                )}

                <form
                  className="chat-composer"
                  onSubmit={sendChatMessage}
                >

                  <textarea
                    value={chatInput}
                    onChange={e => setChatInput(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault()
                        sendChatMessage(e)
                      }
                    }}
                    placeholder="Message LabVision AI..."
                    rows={1}
                    disabled={chatLoading}
                  />

                  <div className="chat-composer-bottom">
                    <span>Enter to send · Shift + Enter for a new line</span>

                    <button
                      type="submit"
                      disabled={!chatInput.trim() || chatLoading}
                    >
                      ↑
                    </button>
                  </div>

                </form>

                <p className="chat-disclaimer">
                  AI can make mistakes. Verify important dimensions, prices and business decisions.
                </p>

              </div>
            </section>
          )}

          {/* SETTINGS */}

          {activePage === 'Settings' && (
            <section className="page-section">

              <PageIntro
                title="Settings"
                subtitle="Manage your workspace appearance and preferences."
              />

              <div className="panel settings-panel">

                <h3>Appearance</h3>

                <p className="muted">
                  Choose how LabCare AI looks on your device.
                </p>

                <div className="setting-row">
                  <div>
                    <strong>Dark Mode</strong>
                    <small>Use a dark interface for your workspace.</small>
                  </div>

                  <button
                    className={`toggle ${theme === 'dark' ? 'toggle-on' : ''}`}
                    onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                  >
                    <span />
                  </button>
                </div>

                <div className="setting-row">
                  <div>
                    <strong>Workspace Name</strong>
                    <small>LabCare Furniture Private Company</small>
                  </div>
                  <span className="setting-value">LabCare Furniture</span>
                </div>

                <div className="setting-row">
                  <div>
                    <strong>Application</strong>
                    <small>LabVision AI ERP Platform</small>
                  </div>
                  <span className="setting-value">Version 1.0.0</span>
                </div>

                <div className="notice-box">
                  User authentication, company profile, database and AI configuration will be connected in upcoming backend modules.
                </div>

              </div>
            </section>
          )}

        </div>

        <footer className="footer">
          <span>© 2026 LabVision AI · Smart ERP Platform</span>
          <span><i className="online-dot" /> System Interface Online</span>
        </footer>

      </main>

      {/* MODALS */}

      {modal && (
        <div
          className="modal-backdrop"
          onClick={closeModal}
        >
          <div
            className="modal-card"
            onClick={e => e.stopPropagation()}
          >

            <div className="modal-heading">

              <div>
                <h2>
                  {modal === 'project'
                    ? (editingProject ? 'Edit Project' : 'Create New Project')
                    : modal === 'product'
                      ? 'Add New Product'
                      : modal === 'customer'
                        ? 'Add New Customer'
                        : 'Create Quotation'}
                </h2>

                <p>Enter the details below to continue.</p>
              </div>

              <button onClick={closeModal}>×</button>

            </div>

            {modal === 'project' && (
              <form onSubmit={addProject}>

                <label>Project Name *</label>
                <input
                  required
                  value={projectForm.name}
                  onChange={e => setProjectForm({
                    ...projectForm,
                    name: e.target.value
                  })}
                  placeholder="Enter project name"
                />

                <label>Client Name *</label>
                <input
                  required
                  value={projectForm.client}
                  onChange={e => setProjectForm({
                    ...projectForm,
                    client: e.target.value
                  })}
                  placeholder="Enter client name"
                />

                <label>Project Type</label>
                <select
                  value={projectForm.type}
                  onChange={e => setProjectForm({
                    ...projectForm,
                    type: e.target.value
                  })}
                >
                  <option>Laboratory</option>
                  <option>Research Lab</option>
                  <option>Medical Lab</option>
                  <option>Chemical Lab</option>
                  <option>Other</option>
                </select>

                <label>Estimated Value (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={projectForm.amount}
                  onChange={e => setProjectForm({
                    ...projectForm,
                    amount: e.target.value
                  })}
                  placeholder="0"
                />

                <ModalActions onCancel={closeModal} />

              </form>
            )}

            {modal === 'product' && (
              <form onSubmit={addProduct}>

                <label>Product Name *</label>
                <input
                  required
                  value={productForm.name}
                  onChange={e => setProductForm({
                    ...productForm,
                    name: e.target.value
                  })}
                  placeholder="e.g. Fume Hood"
                />

                <label>Category</label>
                <select
                  value={productForm.category}
                  onChange={e => setProductForm({
                    ...productForm,
                    category: e.target.value
                  })}
                >
                  <option>Workbench</option>
                  <option>Storage</option>
                  <option>Safety Equipment</option>
                  <option>Utility</option>
                  <option>Other</option>
                </select>

                <label>Dimensions</label>
                <input
                  value={productForm.size}
                  onChange={e => setProductForm({
                    ...productForm,
                    size: e.target.value
                  })}
                  placeholder="W × D × H"
                />

                <label>Unit Price (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={productForm.price}
                  onChange={e => setProductForm({
                    ...productForm,
                    price: e.target.value
                  })}
                  placeholder="0"
                />

                <label>Available Stock</label>
                <input
                  type="number"
                  min="0"
                  value={productForm.stock}
                  onChange={e => setProductForm({
                    ...productForm,
                    stock: e.target.value
                  })}
                  placeholder="0"
                />

                <ModalActions onCancel={() => setModal('')} />

              </form>
            )}

            {modal === 'customer' && (
              <form onSubmit={addCustomer}>

                <label>Customer Name *</label>
                <input
                  required
                  value={customerForm.name}
                  onChange={e => setCustomerForm({
                    ...customerForm,
                    name: e.target.value
                  })}
                  placeholder="Enter customer name"
                />

                <label>Email Address</label>
                <input
                  type="email"
                  value={customerForm.email}
                  onChange={e => setCustomerForm({
                    ...customerForm,
                    email: e.target.value
                  })}
                  placeholder="name@example.com"
                />
<label>Phone Number</label>
                <input
                  value={customerForm.phone}
                  onChange={e => setCustomerForm({
                    ...customerForm,
                    phone: e.target.value
                  })}
                  placeholder="+91"
                />

                <ModalActions onCancel={() => setModal('')} />

              </form>
            )}

            {modal === 'quote' && (
              <form onSubmit={addQuote}>

                <label>Customer Name *</label>

                <input
                  required
                  list="customer-list"
                  value={quoteForm.customer}
                  onChange={e => setQuoteForm({
                    ...quoteForm,
                    customer: e.target.value
                  })}
                  placeholder="Enter or select customer"
                />

                <datalist id="customer-list">
                  {customers.map(c => (
                    <option key={c.id} value={c.name} />
                  ))}
                </datalist>

                <label>Quotation Amount (₹)</label>

                <input
                  type="number"
                  min="0"
                  value={quoteForm.amount}
                  onChange={e => setQuoteForm({
                    ...quoteForm,
                    amount: e.target.value
                  })}
                  placeholder="0"
                />

                <ModalActions onCancel={() => setModal('')} />

              </form>
            )}

          </div>
        </div>
      )}

      {notice && (
        <div className="toast">
          <span>✓</span>
          {notice}
        </div>
      )}

      {offerBuilderOpen && (
        <OfferBuilderModal
          products={products}
          loading={isCreatingOffer}
          onClose={() => setOfferBuilderOpen(false)}
          onGenerate={createNewExcelOffer}
        />
      )}

    </div>
  )
}


// --------------------------------------------------
// REUSABLE COMPONENTS
// --------------------------------------------------

function StatCard({ label, value, change, icon, color }) {
  return (
    <div className="stat-card">

      <div className="stat-top">
        <span>{label}</span>
        <div className={`stat-icon ${color}`}>{icon}</div>
      </div>

      <strong className="stat-value">{value}</strong>

      <p>{change || 'Updated workspace data'}</p>

    </div>
  )
}


function PageIntro({ title, subtitle, action, onAction }) {
  return (
    <div className="page-intro">

      <div>
        <h2>{title}</h2>
        <p>{subtitle}</p>
      </div>

      {action && (
        <button
          className="primary-button"
          onClick={onAction}
        >
          {action}
        </button>
      )}

    </div>
  )
}


function ModalActions({ onCancel }) {
  return (
    <div className="modal-actions">

      <button
        type="button"
        className="outline-button"
        onClick={onCancel}
      >
        Cancel
      </button>

      <button
        type="submit"
        className="primary-button"
      >
        Save Details
      </button>

    </div>
  )
}


function EmptyState({ text }) {
  return (
    <div className="empty-state">
      <span>▧</span>
      <p>{text}</p>
    </div>
  )
}


function ProjectTable({ projects, onEdit, onDelete }) {

  if (!projects.length) {
    return <EmptyState text="No matching projects found." />
  }

  return (
    <div className="table-scroll">

      <table>

        <thead>
          <tr>
            <th>PROJECT</th>
            <th>CLIENT</th>
            <th>TYPE</th>
            <th>DATE</th>
            <th>VALUE</th>
            <th>STATUS</th>
            <th>ACTIONS</th>
          </tr>
        </thead>

        <tbody>

          {projects.map(p => (
            <tr key={p.id}>

              <td>
                <strong>{p.name}</strong>
                <small>{p.id}</small>
              </td>

              <td>{p.client}</td>
              <td>{p.type}</td>
              <td>{p.date}</td>
              <td>{money(p.amount)}</td>

              <td>
                <span className={`status status-${(p.status || 'Pending').toLowerCase().replace(' ', '-')}`}>
                  {p.status || 'Pending'}
                </span>
              </td>

              <td>
                <div style={{ display: 'flex', gap: 6 }}>

                  <button
                    type="button"
                    className="outline-button"
                    style={{ padding: '6px 10px' }}
                    onClick={() => onEdit(p)}
                  >
                    Edit
                  </button>

                  <button
                    type="button"
                    className="outline-button"
                    style={{ padding: '6px 10px' }}
                    onClick={() => onDelete(p)}
                  >
                    Delete
                  </button>

                </div>
              </td>

            </tr>
          ))}

        </tbody>
      </table>

    </div>
  )
}


function ProductTable({ products, inventory }) {

  if (!products.length) {
    return <EmptyState text="No matching products found." />
  }

  return (
    <div className="table-scroll">

      <table>

        <thead>
          <tr>
            <th>PRODUCT</th>
            <th>CATEGORY</th>
            <th>DIMENSIONS</th>
            <th>UNIT PRICE</th>
            <th>STOCK</th>
            {inventory && <th>STOCK STATUS</th>}
          </tr>
        </thead>

        <tbody>

          {products.map(p => (
            <tr key={p.id}>

              <td><strong>{p.name}</strong></td>
              <td>{p.category}</td>
              <td>{p.size || '—'}</td>
              <td>{money(p.price)}</td>
              <td>{p.stock}</td>

              {inventory && (
                <td>
                  <span className={`status ${Number(p.stock) <= 5 ? 'status-pending' : 'status-completed'}`}>
                    {Number(p.stock) <= 5 ? 'Low Stock' : 'Available'}
                  </span>
                </td>
              )}

            </tr>
          ))}

        </tbody>

      </table>

    </div>
  )
}


function CustomerTable({ customers }) {

  if (!customers.length) {
    return <EmptyState text="No matching customers found." />
  }

  return (
    <div className="table-scroll">

      <table>

        <thead>
          <tr>
            <th>CUSTOMER</th>
            <th>EMAIL</th>
            <th>PHONE</th>
            <th>PROJECTS</th>
          </tr>
        </thead>

        <tbody>

          {customers.map(c => (
            <tr key={c.id}>

              <td>
                <strong>{c.name}</strong>
                <small>{c.id}</small>
              </td>

              <td>{c.email || '—'}</td>
              <td>{c.phone || '—'}</td>
              <td>{c.projects}</td>

            </tr>
          ))}

        </tbody>

      </table>

    </div>
  )
}


function QuoteTable({ quotes, onStatusChange, onDownload }) {

  if (!quotes.length) {
    return <EmptyState text="No matching quotations found." />
  }

  return (
    <div className="table-scroll">

      <table>

        <thead>
          <tr>
            <th>QUOTE ID</th>
            <th>CUSTOMER</th>
            <th>DATE</th>
            <th>AMOUNT</th>
            <th>STATUS</th>
            <th>ACTION</th>
            <th>EXCEL</th>
          </tr>
        </thead>

        <tbody>

          {quotes.map(q => (
            <tr key={q.id}>

              <td><strong>{q.id}</strong></td>
              <td>{q.customer}</td>
              <td>{q.date}</td>
              <td>{money(q.amount)}</td>

              <td>
                <span className={`status status-${q.status.toLowerCase()}`}>
                  {q.status}
                </span>
              </td>

              <td>
                <select
                  className="table-select"
                  value={q.status}
                  onChange={e => onStatusChange(q, e.target.value)}
                >
                  <option>Draft</option>
                  <option>Pending</option>
                  <option>Approved</option>
                  <option>Rejected</option>
                </select>
              </td>

              <td>
                {q.offer_number ? (
                  <button
                    type="button"
                    className="outline-button"
                    onClick={() => onDownload(q)}
                    title="Download generated Excel offer"
                  >
                    ↓ Excel
                  </button>
                ) : (
                  <span className="muted">—</span>
                )}
              </td>

            </tr>
          ))}

        </tbody>

      </table>

    </div>
  )
}



const FURNITURE_TYPES = [
  'Wall Bench', 'Island Bench', 'Corner Bench', 'Fume Hood',
  'Slotted Angle Rack', 'Glassware Storage Cabinet', 'Appron Storage Cabinet',
  'Cross Over Bench', 'Pass Box', 'Laminar Air Flow', 'Custom Furniture'
]

const COMPONENT_OPTIONS = [
  'Work Top Natural JetBlack Granite 18 +/- 1 mm thk',
  'M 750 mm wide Storage Cabinet with one Drawer and Two Shutter Combination with one Adjustable shelf',
  'M 750 mm wide Sink Cabinet with Two Shutter',
  'Electrical RaceWay with Internal Wiring',
  'Electrical Socket 6/16 amp (2+2) 6Module',
  'Close Panel', 'Rear Close Panel', 'PP sink with PVC coupler and drain hose',
  'Three Way Swan Neck Type Water Tap with Inlet Pipe and Fittings',
  'Double Sided Two Tier Rack', 'Island frame', 'PP Damper',
  'Utility Valve', 'Fume Hood Super Structure', 'Fume Under Structure',
  'Fume Hood Under Structure Cabinets', 'Electrical Sockets', 'Custom Component'
]

const makeComponent = (description = '', calculation = 'manual', unit = 'Nos') => ({
  id: `cmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  description,
  quantity: '',
  unit,
  rate: '',
  calculation,
})

const makeFurniture = () => ({
  id: `furniture-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  name: 'Wall Bench',
  customName: '',
  length: '', width: '', depth: '', height: '',
  quantity: 1, unit: 'Nos',
  components: [
    makeComponent(COMPONENT_OPTIONS[0], 'granite_area', 'Sq.feet'),
    makeComponent(COMPONENT_OPTIONS[3], 'raceway_length', 'mtr.'),
  ],
})

function calculatedComponentQuantity(component, furniture) {
  const length = Number(furniture.length || 0)
  const width = Number(furniture.width || 0)
  if (component.calculation === 'granite_area') {
    if (!length || !width) return ''
    return ((length * width) / (25.4 * 25.4 * 144)).toFixed(2)
  }
  if (component.calculation === 'raceway_length') {
    if (!length) return ''
    return (length / 1000).toFixed(3)
  }
  return component.quantity
}

function OfferBuilderModal({ products = [], loading, onClose, onGenerate }) {
  const [customer, setCustomer] = useState({ name: '', contact: '', address: '' })
  const [discount, setDiscount] = useState('0')
  const [gstPercent, setGstPercent] = useState('18')
  const [furniture, setFurniture] = useState([makeFurniture()])
  const [formError, setFormError] = useState('')

  const updateFurniture = (id, patch) => setFurniture(current => current.map(item => item.id === id ? { ...item, ...patch } : item))
  const updateComponent = (furnitureId, componentId, patch) => setFurniture(current => current.map(item => item.id !== furnitureId ? item : {
    ...item,
    components: item.components.map(component => component.id === componentId ? { ...component, ...patch } : component),
  }))

  const addFurniture = () => setFurniture(current => [...current, makeFurniture()])
  const removeFurniture = id => setFurniture(current => current.length > 1 ? current.filter(item => item.id !== id) : current)
  const addComponent = id => setFurniture(current => current.map(item => item.id === id ? { ...item, components: [...item.components, makeComponent()] } : item))
  const removeComponent = (furnitureId, componentId) => setFurniture(current => current.map(item => item.id !== furnitureId ? item : {
    ...item, components: item.components.filter(component => component.id !== componentId),
  }))

  const handleFurnitureType = (item, value) => {
    const name = value === 'Custom Furniture' ? (item.customName || '') : value
    const bench = ['Wall Bench', 'Island Bench', 'Corner Bench'].includes(value)
    const components = bench
      ? [makeComponent(COMPONENT_OPTIONS[0], 'granite_area', 'Sq.feet'), makeComponent(COMPONENT_OPTIONS[3], 'raceway_length', 'mtr.')]
      : value === 'Fume Hood'
        ? [makeComponent('Fume Hood Super Structure'), makeComponent('Fume Under Structure'), makeComponent('Fume Hood Under Structure Cabinets'), makeComponent('Work Top Natural JetBlack Granite 18 mm thk with all side raised rails', 'manual', 'Sq.feet'), makeComponent('Utility Valve'), makeComponent('PP Damper'), makeComponent('Electrical Sockets')]
        : []
    updateFurniture(item.id, { name: value, customName: value === 'Custom Furniture' ? item.customName : '', components })
  }

  const submit = () => {
    setFormError('')
    if (!customer.name.trim()) return setFormError('Please enter the customer name.')
    if (!furniture.length) return setFormError('Please add at least one furniture item.')
    for (const item of furniture) {
      if (item.name === 'Custom Furniture' && !item.customName.trim()) return setFormError('Please enter the custom furniture name.')
      if (!Number(item.quantity) || Number(item.quantity) <= 0) return setFormError('Furniture quantity must be greater than zero.')
      if (!item.components.length) return setFormError('Add at least one component for each furniture item.')
      for (const component of item.components) {
        const quantity = calculatedComponentQuantity(component, item)
        if (!component.description.trim() || quantity === '' || !Number(quantity) || component.rate === '' || !Number.isFinite(Number(component.rate)) || Number(component.rate) < 0) {
          return setFormError('Every component needs a description, valid quantity and unit rate. Enter dimensions for auto-calculated quantities.')
        }
      }
    }

    const payload = {
      customer,
      discount: Number(discount || 0),
      gst_percent: Number(gstPercent || 0),
      items: furniture.map(item => ({
        name: item.name === 'Custom Furniture' ? item.customName : item.name,
        dimensions: { length: item.length, width: item.width, depth: item.depth, height: item.height },
        quantity: Number(item.quantity), unit: item.unit,
        components: item.components.map(component => ({
          description: component.description,
          quantity: Number(calculatedComponentQuantity(component, item)),
          unit: component.unit,
          rate: Number(component.rate),
          calculation: component.calculation,
        })),
      })),
    }
    onGenerate(payload)
  }

  return (
    <div className="modal-backdrop offer-modal-backdrop" role="presentation">
      <div className="modal-card offer-builder-card" role="dialog" aria-modal="true" aria-labelledby="offer-builder-title">
        <div className="modal-heading">
          <div>
            <h2 id="offer-builder-title">Create New Offer</h2>
            <p>Enter customer details, edit furniture dimensions and review component quantities.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close offer builder">×</button>
        </div>

        <div className="offer-builder-scroll">
          <section className="offer-form-section">
            <h3>Customer Details</h3>
            <div className="offer-fields-grid">
              <label>Customer Name<input value={customer.name} onChange={e => setCustomer({ ...customer, name: e.target.value })} placeholder="Enter customer / company name" /></label>
              <label>Contact / Email<input value={customer.contact} onChange={e => setCustomer({ ...customer, contact: e.target.value })} placeholder="Phone or email" /></label>
              <label className="offer-wide-field">Customer Address<input value={customer.address} onChange={e => setCustomer({ ...customer, address: e.target.value })} placeholder="Enter billing / site address" /></label>
            </div>
          </section>

          {furniture.map((item, index) => (
            <section className="offer-furniture-card" key={item.id}>
              <div className="offer-section-heading">
                <h3>Furniture {index + 1}</h3>
                {furniture.length > 1 && <button type="button" className="offer-remove-button" onClick={() => removeFurniture(item.id)}>Remove</button>}
              </div>
              <div className="offer-fields-grid">
                <label>Furniture Type<select value={item.name} onChange={e => handleFurnitureType(item, e.target.value)}>{FURNITURE_TYPES.map(type => <option key={type}>{type}</option>)}</select></label>
                {item.name === 'Custom Furniture' && <label>Custom Name<input value={item.customName} onChange={e => updateFurniture(item.id, { customName: e.target.value })} placeholder="Furniture name" /></label>}
                <label>Furniture Quantity<input type="number" min="1" step="1" value={item.quantity} onChange={e => updateFurniture(item.id, { quantity: e.target.value })} /></label>
                <label>Unit<select value={item.unit} onChange={e => updateFurniture(item.id, { unit: e.target.value })}><option>Nos</option><option>Set</option><option>Lot</option><option>Pair</option></select></label>
              </div>

              <div className="offer-dimensions-block">
                <div className="offer-dimensions-title"><strong>Editable Dimensions</strong><span>All dimensions in mm</span></div>
                <div className="offer-dimension-grid">
                  <label>Length (L)<input type="number" min="0" value={item.length} onChange={e => updateFurniture(item.id, { length: e.target.value })} placeholder="e.g. 4090" /></label>
                  <label>Width (W)<input type="number" min="0" value={item.width} onChange={e => updateFurniture(item.id, { width: e.target.value })} placeholder="e.g. 750" /></label>
                  <label>Depth (D)<input type="number" min="0" value={item.depth} onChange={e => updateFurniture(item.id, { depth: e.target.value })} placeholder="e.g. 900" /></label>
                  <label>Height (H)<input type="number" min="0" value={item.height} onChange={e => updateFurniture(item.id, { height: e.target.value })} placeholder="e.g. 850" /></label>
                </div>
                <p className="offer-size-preview">Offer description: {item.name === 'Fume Hood' ? `L ${item.length || '—'} × D ${item.depth || '—'} × H ${item.height || '—'} mm` : `L ${item.length || '—'} × W ${item.width || '—'} × H ${item.height || '—'} mm`}</p>
              </div>

              <div className="offer-components-heading"><div><h4>Components / Sub-items</h4><p>Quantities and rates can be edited. Auto quantities use the current dimensions.</p></div><button type="button" className="outline-button" onClick={() => addComponent(item.id)}>＋ Add Component</button></div>
              <div className="offer-component-list">
                {item.components.map((component, componentIndex) => {
                  const autoQuantity = calculatedComponentQuantity(component, item)
                  return (
                    <div className="offer-component-row" key={component.id}>
                      <div className="offer-component-name"><label>Component {componentIndex + 1}<input list={`component-options-${item.id}`} value={component.description} onChange={e => {
                        const matchedProduct = products.find(product => String(product.name || '').toLowerCase() === e.target.value.toLowerCase())
                        updateComponent(item.id, component.id, matchedProduct
                          ? { description: e.target.value, rate: matchedProduct.price ?? matchedProduct.rate ?? component.rate, unit: matchedProduct.unit || matchedProduct.uom || component.unit }
                          : { description: e.target.value })
                      }} placeholder="Select or type component" /></label><datalist id={`component-options-${item.id}`}>{COMPONENT_OPTIONS.map(option => <option key={option} value={option} />)}{products.map(product => <option key={product.id || product.name} value={product.name} />)}</datalist></div>
                      <label>Qty<input type="number" min="0" step="0.001" value={autoQuantity} readOnly={component.calculation !== 'manual'} onChange={e => updateComponent(item.id, component.id, { quantity: e.target.value })} placeholder="Qty" /></label>
                      <label>Unit<select value={component.unit} onChange={e => updateComponent(item.id, component.id, { unit: e.target.value })}><option>Nos</option><option>Sq.feet</option><option>mtr.</option><option>rmt.</option><option>Set</option><option>Kg</option><option>Sqm.</option><option>Lot</option></select></label>
                      <label>Rate (₹)<input type="number" min="0" step="0.01" value={component.rate} onChange={e => updateComponent(item.id, component.id, { rate: e.target.value })} placeholder="Enter rate" /></label>
                      <label>Quantity Mode<select value={component.calculation} onChange={e => updateComponent(item.id, component.id, { calculation: e.target.value })}><option value="manual">Manual</option><option value="granite_area">Auto: L × W area</option><option value="raceway_length">Auto: L in metres</option></select></label>
                      <button type="button" className="offer-component-remove" onClick={() => removeComponent(item.id, component.id)} aria-label="Remove component">×</button>
                    </div>
                  )
                })}
              </div>
            </section>
          ))}

          <button type="button" className="outline-button offer-add-furniture" onClick={addFurniture}>＋ Add Another Furniture</button>

          <section className="offer-form-section">
            <h3>Offer Calculation</h3>
            <div className="offer-fields-grid offer-tax-grid">
              <label>Discount (₹)<input type="number" min="0" value={discount} onChange={e => setDiscount(e.target.value)} /></label>
              <label>GST (%)<input type="number" min="0" max="100" step="0.01" value={gstPercent} onChange={e => setGstPercent(e.target.value)} /></label>
            </div>
          </section>
        </div>

        {formError && <p className="offer-form-error">{formError}</p>}
        <div className="modal-actions offer-modal-actions">
          <button type="button" className="outline-button" onClick={onClose} disabled={loading}>Cancel</button>
          <button type="button" className="primary-button" onClick={submit} disabled={loading}>{loading ? 'Generating Excel…' : 'Generate Excel Offer'}</button>
        </div>
      </div>
    </div>
  )
}

function App() {
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [loginLoading, setLoginLoading] = useState(false)
  const [loginError, setLoginError] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')

  useEffect(() => {
    let active = true
    const restoreSession = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/auth/me`, { credentials: 'include' })
        const data = await response.json()
        if (active && response.ok && data.success) setUser(data.user)
      } catch {
        // A missing backend/session keeps the login screen visible.
      } finally {
        if (active) setAuthLoading(false)
      }
    }
    restoreSession()
    return () => { active = false }
  }, [])

  const handleLogin = async (event) => {
    event.preventDefault()
    if (!username.trim() || !password) {
      setLoginError('Enter your username and password.')
      return
    }
    setLoginLoading(true)
    setLoginError('')
    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password })
      })
      const data = await response.json()
      if (!response.ok || !data.success) throw new Error(data.detail || 'Login failed.')
      setUser(data.user)
      setPassword('')
    } catch (error) {
      setLoginError(error.message || 'Could not connect to Radoss Nexus.')
    } finally {
      setLoginLoading(false)
    }
  }

  const handleLogout = async () => {
    try {
      await fetch(`${API_BASE_URL}/api/auth/logout`, { method: 'POST', credentials: 'include' })
    } finally {
      setUser(null)
      setPassword('')
      setUsername('')
    }
  }

  if (authLoading) {
    return <div className="rn-auth-screen"><div className="rn-auth-card"><div className="rn-auth-mark">R</div><h1>Radoss Nexus</h1><p>Restoring your secure session…</p></div></div>
  }

  if (!user) {
    return (
      <div className="rn-auth-screen">
        <form className="rn-auth-card" onSubmit={handleLogin}>
          <div className="rn-auth-brand"><div className="rn-auth-mark">R</div><div><span>RADOSs LABCARE PVT. LTD.</span><h1>Radoss Nexus</h1></div></div>
          <p className="rn-auth-tagline">One Platform. Smarter Business.</p>
          <div className="rn-auth-divider" />
          <h2>Welcome back</h2>
          <p className="rn-auth-subtitle">Sign in to access your business workspace.</p>
          <label className="rn-auth-label">Username<input autoComplete="username" value={username} onChange={event => setUsername(event.target.value)} placeholder="Enter your username" /></label>
          <label className="rn-auth-label">Password<input type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} placeholder="Enter your password" /></label>
          {loginError && <div className="rn-auth-error" role="alert">{loginError}</div>}
          <button className="rn-auth-submit" type="submit" disabled={loginLoading}>{loginLoading ? 'Signing in…' : 'Sign in securely'}</button>
          <small className="rn-auth-foot">Private company workspace · Authorized users only</small>
        </form>
      </div>
    )
  }

  return <DashboardApp key={user.id} user={user} onLogout={handleLogout} />
}

export default App
