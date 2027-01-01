import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { Plus, Trash2, Copy, RotateCcw, AlertCircle, CheckCircle2, FileText, AlertTriangle, Link, MessageSquare, List, DollarSign, Save, FolderOpen, X, Clock, Loader2, Download } from 'lucide-react';
import { ToolPageHeader } from '@/components/ToolPageHeader';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/hooks/useTranslation';
import { usePageLoading } from '@/hooks/usePageLoading';
import { useClipboard } from '@/hooks/useClipboard';
import { AdCopyValidatorSkeleton } from '@/components/skeletons';
import { buildAdsEditorCsv, isValidFinalUrl, MIN_PRICE_ITEMS } from '@/utils/adsEditorCsv';
import { toast } from '@/hooks/use-toast';

interface AdCopyDraft {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  headlines: Headline[];
  descriptions: Description[];
  sitelinks: Sitelink[];
  callouts: Callout[];
  snippets: StructuredSnippet[];
  prices: PriceExtension[];
}

const DRAFTS_STORAGE_KEY = 'ad-copy-validator-drafts';
const AUTOSAVE_STORAGE_KEY = 'ad-copy-validator-autosave';
const AUTOSAVE_ENABLED_KEY = 'ad-copy-validator-autosave-enabled';
const AUTOSAVE_INTERVAL = 5000; // 5 seconds

interface Headline {
  id: string;
  text: string;
}

interface Description {
  id: string;
  text: string;
}

interface Sitelink {
  id: string;
  title: string;
  description1: string;
  description2: string;
}

interface Callout {
  id: string;
  text: string;
}

interface StructuredSnippet {
  id: string;
  header: string;
  values: string[];
}

interface PriceExtension {
  id: string;
  header: string;
  price: string;
  unit: string;
  description: string;
}

const SNIPPET_HEADERS = [
  'Amenities',
  'Brands',
  'Courses',
  'Degree programs',
  'Destinations',
  'Featured hotels',
  'Insurance coverage',
  'Models',
  'Neighborhoods',
  'Service catalog',
  'Shows',
  'Styles',
  'Types',
];

const PRICE_UNITS = [
  'None',
  'per hour',
  'per day',
  'per week',
  'per month',
  'per year',
  'per night',
  'per item',
];

const MAX_HEADLINE_LENGTH = 30;
const MAX_DESCRIPTION_LENGTH = 90;
const MAX_HEADLINES = 15;
const MAX_DESCRIPTIONS = 4;
const MAX_SITELINK_TITLE_LENGTH = 25;
const MAX_SITELINK_DESC_LENGTH = 35;
const MAX_SITELINKS = 6;
const MAX_CALLOUT_LENGTH = 25;
const MAX_CALLOUTS = 10;
const MAX_SNIPPET_VALUE_LENGTH = 25;
const MAX_SNIPPET_VALUES = 10;
const MIN_SNIPPET_VALUES = 3;
const MAX_PRICE_HEADER_LENGTH = 25;
const MAX_PRICE_DESC_LENGTH = 25;
const MAX_PRICES = 8;

const SAMPLE_HEADLINES: Headline[] = [
  { id: '1', text: 'Shop the Best Deals Today' },
  { id: '2', text: 'Free Shipping on Orders $50+' },
  { id: '3', text: 'Quality Products, Low Prices' },
  { id: '4', text: 'New Arrivals Just In' },
];

const SAMPLE_DESCRIPTIONS: Description[] = [
  { id: '1', text: 'Discover our wide selection of premium products at unbeatable prices. Shop now!' },
  { id: '2', text: 'Join millions of satisfied customers. Fast shipping and easy returns guaranteed.' },
];

export default function AdCopyValidator() {
  const isLoading = usePageLoading(400);
  const { copy } = useClipboard();
  const { t } = useTranslation();
  
  const [headlines, setHeadlines] = useState<Headline[]>([
    { id: '1', text: '' },
    { id: '2', text: '' },
    { id: '3', text: '' },
  ]);
  
  const [descriptions, setDescriptions] = useState<Description[]>([
    { id: '1', text: '' },
    { id: '2', text: '' },
  ]);

  const [sitelinks, setSitelinks] = useState<Sitelink[]>([
    { id: '1', title: '', description1: '', description2: '' },
    { id: '2', title: '', description1: '', description2: '' },
  ]);

  const [callouts, setCallouts] = useState<Callout[]>([
    { id: '1', text: '' },
    { id: '2', text: '' },
    { id: '3', text: '' },
    { id: '4', text: '' },
  ]);

  const [snippets, setSnippets] = useState<StructuredSnippet[]>([
    { id: '1', header: 'Types', values: ['', '', ''] },
  ]);

  const [prices, setPrices] = useState<PriceExtension[]>([
    { id: '1', header: '', price: '', unit: 'None', description: '' },
    { id: '2', header: '', price: '', unit: 'None', description: '' },
    { id: '3', header: '', price: '', unit: 'None', description: '' },
  ]);

  const [bulkHeadlines, setBulkHeadlines] = useState('');
  const [bulkDescriptions, setBulkDescriptions] = useState('');

  // Draft management state
  const [drafts, setDrafts] = useState<AdCopyDraft[]>([]);
  const [draftName, setDraftName] = useState('');
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [loadDialogOpen, setLoadDialogOpen] = useState(false);

  // CSV export target
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [exportTried, setExportTried] = useState(false);
  const [exportTarget, setExportTarget] = useState({ campaign: '', adGroup: '', finalUrl: '' });
  const exportFields = [
    { key: 'campaign' as const, label: t('adcopy.exportCampaign'), type: 'text', valid: !!exportTarget.campaign.trim(), error: t('adcopy.exportRequired') },
    { key: 'adGroup' as const, label: t('adcopy.exportAdGroup'), type: 'text', valid: !!exportTarget.adGroup.trim(), error: t('adcopy.exportRequired') },
    { key: 'finalUrl' as const, label: t('adcopy.exportFinalUrl'), type: 'url', valid: isValidFinalUrl(exportTarget.finalUrl), error: t('adcopy.exportUrlInvalid') },
  ];

  // Auto-save state
  const [autoSaveEnabled, setAutoSaveEnabled] = useState(() => {
    try {
      const stored = localStorage.getItem(AUTOSAVE_ENABLED_KEY);
      return stored ? JSON.parse(stored) : true;
    } catch {
      return true;
    }
  });
  const [lastAutoSave, setLastAutoSave] = useState<Date | null>(null);
  const [isAutoSaving, setIsAutoSaving] = useState(false);
  const autoSaveTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Load drafts from localStorage on mount
  useEffect(() => {
    try {
      const storedDrafts = localStorage.getItem(DRAFTS_STORAGE_KEY);
      if (storedDrafts) {
        setDrafts(JSON.parse(storedDrafts));
      }
    } catch (error) {
      console.error('Failed to load drafts from localStorage:', error);
    }
  }, []);

  // Load auto-saved data on mount
  useEffect(() => {
    try {
      const autoSaved = localStorage.getItem(AUTOSAVE_STORAGE_KEY);
      if (autoSaved) {
        const data = JSON.parse(autoSaved);
        // Check if auto-save data has content (not empty default state)
        const hasContent = data.headlines?.some((h: Headline) => h.text) ||
                          data.descriptions?.some((d: Description) => d.text) ||
                          data.sitelinks?.some((s: Sitelink) => s.title) ||
                          data.callouts?.some((c: Callout) => c.text);
        
        if (hasContent && data.timestamp) {
          const savedTime = new Date(data.timestamp);
          const now = new Date();
          const hoursDiff = (now.getTime() - savedTime.getTime()) / (1000 * 60 * 60);
          
          // Only restore if saved within last 24 hours
          if (hoursDiff < 24) {
            setHeadlines(data.headlines || headlines);
            setDescriptions(data.descriptions || descriptions);
            setSitelinks(data.sitelinks || sitelinks);
            setCallouts(data.callouts || callouts);
            setSnippets(data.snippets || snippets);
            setPrices(data.prices || prices);
            setLastAutoSave(savedTime);
            toast({
              title: t('adcopy.draftRestored'),
              description: t('adcopy.draftRestoredDesc', { time: savedTime.toLocaleTimeString() }),
            });
          }
        }
      }
    } catch (error) {
      console.error('Failed to load auto-saved data:', error);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Save drafts to localStorage whenever they change
  useEffect(() => {
    try {
      localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(drafts));
    } catch (error) {
      console.error('Failed to save drafts to localStorage:', error);
    }
  }, [drafts]);

  // Save auto-save enabled preference
  useEffect(() => {
    try {
      localStorage.setItem(AUTOSAVE_ENABLED_KEY, JSON.stringify(autoSaveEnabled));
    } catch (error) {
      console.error('Failed to save auto-save preference:', error);
    }
  }, [autoSaveEnabled]);

  // Auto-save function
  const performAutoSave = useCallback(() => {
    if (!autoSaveEnabled) return;

    // Check if there's any content to save
    const hasContent = headlines.some(h => h.text) ||
                      descriptions.some(d => d.text) ||
                      sitelinks.some(s => s.title) ||
                      callouts.some(c => c.text);

    if (!hasContent) return;

    setIsAutoSaving(true);
    
    try {
      const autoSaveData = {
        headlines,
        descriptions,
        sitelinks,
        callouts,
        snippets,
        prices,
        timestamp: new Date().toISOString(),
      };
      localStorage.setItem(AUTOSAVE_STORAGE_KEY, JSON.stringify(autoSaveData));
      setLastAutoSave(new Date());
    } catch (error) {
      console.error('Auto-save failed:', error);
    } finally {
      setTimeout(() => setIsAutoSaving(false), 500);
    }
  }, [autoSaveEnabled, headlines, descriptions, sitelinks, callouts, snippets, prices]);

  // Auto-save effect with debounce
  useEffect(() => {
    if (!autoSaveEnabled) return;

    // Clear existing timeout
    if (autoSaveTimeoutRef.current) {
      clearTimeout(autoSaveTimeoutRef.current);
    }

    // Set new timeout for auto-save
    autoSaveTimeoutRef.current = setTimeout(() => {
      performAutoSave();
    }, AUTOSAVE_INTERVAL);

    // Cleanup on unmount or when dependencies change
    return () => {
      if (autoSaveTimeoutRef.current) {
        clearTimeout(autoSaveTimeoutRef.current);
      }
    };
  }, [autoSaveEnabled, headlines, descriptions, sitelinks, callouts, snippets, prices, performAutoSave]);

  // Toggle auto-save
  const toggleAutoSave = useCallback(() => {
    setAutoSaveEnabled((prev: boolean) => {
      const newValue = !prev;
      if (newValue) {
        toast({ title: t('adcopy.autoSaveOn'), description: t('adcopy.autoSaveEnabledDesc') });
      } else {
        toast({ title: t('adcopy.autoSaveOff'), description: t('adcopy.autoSaveDisabledDesc') });
      }
      return newValue;
    });
  }, []);

  // Validation results
  const headlineValidation = useMemo(() => {
    return headlines.map(h => ({
      ...h,
      length: h.text.length,
      isValid: h.text.length > 0 && h.text.length <= MAX_HEADLINE_LENGTH,
      isEmpty: h.text.length === 0,
      isOverLimit: h.text.length > MAX_HEADLINE_LENGTH,
    }));
  }, [headlines]);

  const descriptionValidation = useMemo(() => {
    return descriptions.map(d => ({
      ...d,
      length: d.text.length,
      isValid: d.text.length > 0 && d.text.length <= MAX_DESCRIPTION_LENGTH,
      isEmpty: d.text.length === 0,
      isOverLimit: d.text.length > MAX_DESCRIPTION_LENGTH,
    }));
  }, [descriptions]);

  const sitelinkValidation = useMemo(() => {
    return sitelinks.map(s => ({
      ...s,
      titleLength: s.title.length,
      desc1Length: s.description1.length,
      desc2Length: s.description2.length,
      isTitleValid: s.title.length > 0 && s.title.length <= MAX_SITELINK_TITLE_LENGTH,
      isDesc1Valid: s.description1.length === 0 || s.description1.length <= MAX_SITELINK_DESC_LENGTH,
      isDesc2Valid: s.description2.length === 0 || s.description2.length <= MAX_SITELINK_DESC_LENGTH,
      isTitleEmpty: s.title.length === 0,
      isTitleOverLimit: s.title.length > MAX_SITELINK_TITLE_LENGTH,
      isDesc1OverLimit: s.description1.length > MAX_SITELINK_DESC_LENGTH,
      isDesc2OverLimit: s.description2.length > MAX_SITELINK_DESC_LENGTH,
      isComplete: s.title.length > 0 && s.title.length <= MAX_SITELINK_TITLE_LENGTH,
    }));
  }, [sitelinks]);

  const calloutValidation = useMemo(() => {
    return callouts.map(c => ({
      ...c,
      length: c.text.length,
      isValid: c.text.length > 0 && c.text.length <= MAX_CALLOUT_LENGTH,
      isEmpty: c.text.length === 0,
      isOverLimit: c.text.length > MAX_CALLOUT_LENGTH,
    }));
  }, [callouts]);

  const snippetValidation = useMemo(() => {
    return snippets.map(s => {
      const valueValidations = s.values.map(v => ({
        text: v,
        length: v.length,
        isValid: v.length > 0 && v.length <= MAX_SNIPPET_VALUE_LENGTH,
        isEmpty: v.length === 0,
        isOverLimit: v.length > MAX_SNIPPET_VALUE_LENGTH,
      }));
      const validValues = valueValidations.filter(v => v.isValid).length;
      const invalidValues = valueValidations.filter(v => v.isOverLimit).length;
      return {
        ...s,
        valueValidations,
        validValues,
        invalidValues,
        hasHeader: s.header.length > 0,
        isComplete: s.header.length > 0 && validValues >= MIN_SNIPPET_VALUES,
        hasInvalidValues: invalidValues > 0,
      };
    });
  }, [snippets]);

  const priceValidation = useMemo(() => {
    return prices.map(p => ({
      ...p,
      headerLength: p.header.length,
      descLength: p.description.length,
      isHeaderValid: p.header.length > 0 && p.header.length <= MAX_PRICE_HEADER_LENGTH,
      isDescValid: p.description.length === 0 || p.description.length <= MAX_PRICE_DESC_LENGTH,
      isPriceValid: p.price.length > 0,
      isHeaderEmpty: p.header.length === 0,
      isHeaderOverLimit: p.header.length > MAX_PRICE_HEADER_LENGTH,
      isDescOverLimit: p.description.length > MAX_PRICE_DESC_LENGTH,
      isComplete: p.header.length > 0 && p.header.length <= MAX_PRICE_HEADER_LENGTH && p.price.length > 0,
    }));
  }, [prices]);

  // Stats
  const stats = useMemo(() => {
    const validHeadlines = headlineValidation.filter(h => h.isValid).length;
    const validDescriptions = descriptionValidation.filter(d => d.isValid).length;
    const invalidHeadlines = headlineValidation.filter(h => h.isOverLimit).length;
    const invalidDescriptions = descriptionValidation.filter(d => d.isOverLimit).length;
    const validSitelinks = sitelinkValidation.filter(s => s.isComplete).length;
    const invalidSitelinks = sitelinkValidation.filter(s => s.isTitleOverLimit || s.isDesc1OverLimit || s.isDesc2OverLimit).length;
    const validCallouts = calloutValidation.filter(c => c.isValid).length;
    const invalidCallouts = calloutValidation.filter(c => c.isOverLimit).length;
    const validSnippets = snippetValidation.filter(s => s.isComplete).length;
    const invalidSnippetValues = snippetValidation.reduce((acc, s) => acc + s.invalidValues, 0);
    const validPrices = priceValidation.filter(p => p.isComplete).length;
    const invalidPrices = priceValidation.filter(p => p.isHeaderOverLimit || p.isDescOverLimit).length;
    
    return {
      validHeadlines,
      validDescriptions,
      invalidHeadlines,
      invalidDescriptions,
      validSitelinks,
      invalidSitelinks,
      validCallouts,
      invalidCallouts,
      validSnippets,
      invalidSnippetValues,
      validPrices,
      invalidPrices,
      totalHeadlines: headlines.length,
      totalDescriptions: descriptions.length,
      totalSitelinks: sitelinks.length,
      totalCallouts: callouts.length,
      totalSnippets: snippets.length,
      totalPrices: prices.length,
      isRSAReady: validHeadlines >= 3 && validDescriptions >= 2,
    };
  }, [headlineValidation, descriptionValidation, sitelinkValidation, calloutValidation, snippetValidation, priceValidation, headlines.length, descriptions.length, sitelinks.length, callouts.length, snippets.length, prices.length]);

  const updateHeadline = (id: string, text: string) => {
    setHeadlines(prev => prev.map(h => h.id === id ? { ...h, text } : h));
  };

  const updateDescription = (id: string, text: string) => {
    setDescriptions(prev => prev.map(d => d.id === id ? { ...d, text } : d));
  };

  const updateSitelink = (id: string, field: 'title' | 'description1' | 'description2', value: string) => {
    setSitelinks(prev => prev.map(s => s.id === id ? { ...s, [field]: value } : s));
  };

  const updateCallout = (id: string, text: string) => {
    setCallouts(prev => prev.map(c => c.id === id ? { ...c, text } : c));
  };

  const updateSnippetHeader = (id: string, header: string) => {
    setSnippets(prev => prev.map(s => s.id === id ? { ...s, header } : s));
  };

  const updateSnippetValue = (snippetId: string, valueIndex: number, value: string) => {
    setSnippets(prev => prev.map(s => 
      s.id === snippetId 
        ? { ...s, values: s.values.map((v, i) => i === valueIndex ? value : v) }
        : s
    ));
  };

  const addSnippetValue = (snippetId: string) => {
    setSnippets(prev => prev.map(s => {
      if (s.id === snippetId && s.values.length < MAX_SNIPPET_VALUES) {
        return { ...s, values: [...s.values, ''] };
      }
      return s;
    }));
  };

  const removeSnippetValue = (snippetId: string, valueIndex: number) => {
    setSnippets(prev => prev.map(s => {
      if (s.id === snippetId && s.values.length > MIN_SNIPPET_VALUES) {
        return { ...s, values: s.values.filter((_, i) => i !== valueIndex) };
      }
      return s;
    }));
  };

  const updatePrice = (id: string, field: 'header' | 'price' | 'unit' | 'description', value: string) => {
    setPrices(prev => prev.map(p => p.id === id ? { ...p, [field]: value } : p));
  };

  const addHeadline = () => {
    if (headlines.length >= MAX_HEADLINES) {
      toast({ title: t('adcopy.maxReached'), description: t('adcopy.maxHeadlines', { max: MAX_HEADLINES }) });
      return;
    }
    setHeadlines(prev => [...prev, { id: Date.now().toString(), text: '' }]);
  };

  const addDescription = () => {
    if (descriptions.length >= MAX_DESCRIPTIONS) {
      toast({ title: t('adcopy.maxReached'), description: t('adcopy.maxDescriptions', { max: MAX_DESCRIPTIONS }) });
      return;
    }
    setDescriptions(prev => [...prev, { id: Date.now().toString(), text: '' }]);
  };

  const addSitelink = () => {
    if (sitelinks.length >= MAX_SITELINKS) {
      toast({ title: t('adcopy.maxReached'), description: t('adcopy.maxSitelinks', { max: MAX_SITELINKS }) });
      return;
    }
    setSitelinks(prev => [...prev, { id: Date.now().toString(), title: '', description1: '', description2: '' }]);
  };

  const addCallout = () => {
    if (callouts.length >= MAX_CALLOUTS) {
      toast({ title: t('adcopy.maxReached'), description: t('adcopy.maxCallouts', { max: MAX_CALLOUTS }) });
      return;
    }
    setCallouts(prev => [...prev, { id: Date.now().toString(), text: '' }]);
  };

  const addSnippet = () => {
    if (snippets.length >= 2) {
      toast({ title: t('adcopy.maxReached'), description: t('adcopy.maxSnippets') });
      return;
    }
    setSnippets(prev => [...prev, { id: Date.now().toString(), header: 'Brands', values: ['', '', ''] }]);
  };

  const addPrice = () => {
    if (prices.length >= MAX_PRICES) {
      toast({ title: t('adcopy.maxReached'), description: t('adcopy.maxPrices', { max: MAX_PRICES }) });
      return;
    }
    setPrices(prev => [...prev, { id: Date.now().toString(), header: '', price: '', unit: 'None', description: '' }]);
  };

  const removeHeadline = (id: string) => {
    if (headlines.length <= 3) {
      toast({ title: t('adcopy.minRequired'), description: t('adcopy.minHeadlines') });
      return;
    }
    setHeadlines(prev => prev.filter(h => h.id !== id));
  };

  const removeDescription = (id: string) => {
    if (descriptions.length <= 2) {
      toast({ title: t('adcopy.minRequired'), description: t('adcopy.minDescriptions') });
      return;
    }
    setDescriptions(prev => prev.filter(d => d.id !== id));
  };

  const removeSitelink = (id: string) => {
    if (sitelinks.length <= 2) {
      toast({ title: t('adcopy.minRequired'), description: t('adcopy.minSitelinks') });
      return;
    }
    setSitelinks(prev => prev.filter(s => s.id !== id));
  };

  const removeCallout = (id: string) => {
    if (callouts.length <= 4) {
      toast({ title: t('adcopy.minRequired'), description: t('adcopy.minCallouts') });
      return;
    }
    setCallouts(prev => prev.filter(c => c.id !== id));
  };

  const removeSnippet = (id: string) => {
    if (snippets.length <= 1) {
      toast({ title: t('adcopy.minRequired'), description: t('adcopy.minSnippets') });
      return;
    }
    setSnippets(prev => prev.filter(s => s.id !== id));
  };

  const removePrice = (id: string) => {
    if (prices.length <= 3) {
      toast({ title: t('adcopy.minRequired'), description: t('adcopy.minPrices') });
      return;
    }
    setPrices(prev => prev.filter(p => p.id !== id));
  };

  const loadSample = () => {
    setHeadlines(SAMPLE_HEADLINES);
    setDescriptions(SAMPLE_DESCRIPTIONS);
    setSitelinks([
      { id: '1', title: 'Shop Now', description1: 'Browse our collection', description2: 'Find your perfect item' },
      { id: '2', title: 'Free Shipping', description1: 'On orders over $50', description2: 'Fast delivery guaranteed' },
      { id: '3', title: 'Contact Us', description1: 'Get in touch today', description2: 'We are here to help' },
    ]);
    setCallouts([
      { id: '1', text: 'Free Returns' },
      { id: '2', text: '24/7 Support' },
      { id: '3', text: 'Price Match' },
      { id: '4', text: 'Fast Delivery' },
    ]);
    setSnippets([
      { id: '1', header: 'Brands', values: ['Nike', 'Adidas', 'Puma', 'Reebok'] },
    ]);
    setPrices([
      { id: '1', header: 'Basic Plan', price: '$9.99', unit: 'per month', description: 'For individuals' },
      { id: '2', header: 'Pro Plan', price: '$29.99', unit: 'per month', description: 'For small teams' },
      { id: '3', header: 'Enterprise', price: '$99.99', unit: 'per month', description: 'For large orgs' },
    ]);
    toast({ title: t('adcopy.sampleLoaded'), description: t('adcopy.sampleLoadedDesc') });
  };

  const reset = () => {
    setHeadlines([
      { id: '1', text: '' },
      { id: '2', text: '' },
      { id: '3', text: '' },
    ]);
    setDescriptions([
      { id: '1', text: '' },
      { id: '2', text: '' },
    ]);
    setSitelinks([
      { id: '1', title: '', description1: '', description2: '' },
      { id: '2', title: '', description1: '', description2: '' },
    ]);
    setCallouts([
      { id: '1', text: '' },
      { id: '2', text: '' },
      { id: '3', text: '' },
      { id: '4', text: '' },
    ]);
    setSnippets([
      { id: '1', header: 'Types', values: ['', '', ''] },
    ]);
    setPrices([
      { id: '1', header: '', price: '', unit: 'None', description: '' },
      { id: '2', header: '', price: '', unit: 'None', description: '' },
      { id: '3', header: '', price: '', unit: 'None', description: '' },
    ]);
    setBulkHeadlines('');
    setBulkDescriptions('');
    toast({ title: t('common.reset'), description: t('adcopy.resetDesc') });
  };

  const saveDraft = () => {
    if (!draftName.trim()) {
      toast({ title: t('toast.error'), description: t('adcopy.enterDraftNameError'), variant: 'destructive' });
      return;
    }

    const existingDraftIndex = drafts.findIndex(d => d.name.toLowerCase() === draftName.trim().toLowerCase());
    const now = new Date().toISOString();

    if (existingDraftIndex >= 0) {
      // Update existing draft
      const updatedDrafts = [...drafts];
      updatedDrafts[existingDraftIndex] = {
        ...updatedDrafts[existingDraftIndex],
        updatedAt: now,
        headlines,
        descriptions,
        sitelinks,
        callouts,
        snippets,
        prices,
      };
      setDrafts(updatedDrafts);
      toast({ title: t('adcopy.draftUpdated'), description: `"${draftName}"` });
    } else {
      // Create new draft
      const newDraft: AdCopyDraft = {
        id: Date.now().toString(),
        name: draftName.trim(),
        createdAt: now,
        updatedAt: now,
        headlines,
        descriptions,
        sitelinks,
        callouts,
        snippets,
        prices,
      };
      setDrafts(prev => [...prev, newDraft]);
      toast({ title: t('adcopy.draftSaved'), description: `"${draftName}"` });
    }

    setDraftName('');
    setSaveDialogOpen(false);
  };

  const loadDraft = (draft: AdCopyDraft) => {
    setHeadlines(draft.headlines);
    setDescriptions(draft.descriptions);
    setSitelinks(draft.sitelinks);
    setCallouts(draft.callouts);
    setSnippets(draft.snippets);
    setPrices(draft.prices);
    setLoadDialogOpen(false);
    toast({ title: t('adcopy.draftLoaded'), description: `"${draft.name}"` });
  };

  const deleteDraft = (draftId: string) => {
    const draft = drafts.find(d => d.id === draftId);
    setDrafts(prev => prev.filter(d => d.id !== draftId));
    toast({ title: t('adcopy.draftDeleted'), description: `"${draft?.name}"` });
  };

  const importBulk = () => {
    const newHeadlines = bulkHeadlines
      .split('\n')
      .map(t => t.trim())
      .filter(t => t.length > 0)
      .slice(0, MAX_HEADLINES)
      .map((text, i) => ({ id: `bulk-h-${i}`, text }));
    
    const newDescriptions = bulkDescriptions
      .split('\n')
      .map(t => t.trim())
      .filter(t => t.length > 0)
      .slice(0, MAX_DESCRIPTIONS)
      .map((text, i) => ({ id: `bulk-d-${i}`, text }));

    if (newHeadlines.length > 0) {
      setHeadlines(newHeadlines.length >= 3 ? newHeadlines : [...newHeadlines, ...Array(3 - newHeadlines.length).fill(null).map((_, i) => ({ id: `empty-h-${i}`, text: '' }))]);
    }
    if (newDescriptions.length > 0) {
      setDescriptions(newDescriptions.length >= 2 ? newDescriptions : [...newDescriptions, ...Array(2 - newDescriptions.length).fill(null).map((_, i) => ({ id: `empty-d-${i}`, text: '' }))]);
    }

    toast({ 
      title: t('adcopy.imported'), 
      description: t('adcopy.importedDesc', { headlines: newHeadlines.length, descriptions: newDescriptions.length })
    });
  };

  const copyAllValid = () => {
    const validH = headlineValidation.filter(h => h.isValid).map(h => h.text);
    const validD = descriptionValidation.filter(d => d.isValid).map(d => d.text);
    const output = `Headlines:\n${validH.join('\n')}\n\nDescriptions:\n${validD.join('\n')}`;
    copy(output);
    toast({ title: t('adcopy.copied'), description: t('adcopy.copiedDesc') });
  };

  // Export to Google Ads Editor CSV format
  const exportToGoogleAdsCSV = () => {
    const validHeadlineTexts = headlineValidation.filter(h => h.isValid).map(h => h.text);
    const validDescriptionTexts = descriptionValidation.filter(d => d.isValid).map(d => d.text);
    const validSitelinkData = sitelinkValidation.filter(s => s.isComplete && s.isDesc1Valid && s.isDesc2Valid);
    const validCalloutTexts = calloutValidation.filter(c => c.isValid).map(c => c.text);
    const validSnippetData = snippetValidation
      .filter(s => s.isComplete)
      .map(s => ({ header: s.header, values: s.valueValidations.filter(v => v.isValid).map(v => v.text) }));
    const completePrices = priceValidation.filter(p => p.isComplete && p.isDescValid);
    const validPriceData = completePrices.length >= MIN_PRICE_ITEMS ? completePrices : [];

    if (validHeadlineTexts.length < 3 || validDescriptionTexts.length < 2) {
      toast({
        title: t('adcopy.cannotExport'),
        description: t('adcopy.cannotExportDesc'),
        variant: 'destructive',
      });
      return;
    }

    const csvContent = buildAdsEditorCsv(exportTarget, {
      headlines: validHeadlineTexts,
      descriptions: validDescriptionTexts,
      sitelinks: validSitelinkData,
      callouts: validCalloutTexts,
      snippets: validSnippetData,
      prices: validPriceData,
    });

    // Download the file
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `google-ads-export-${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    toast({
      title: t('adcopy.exportedSuccess'),
      description: `RSA: ${validHeadlineTexts.length}H, ${validDescriptionTexts.length}D, ${validSitelinkData.length} sitelinks, ${validCalloutTexts.length} callouts, ${validSnippetData.length} snippets, ${validPriceData.length} prices`,
    });
  };

  const submitExport = (e: React.FormEvent) => {
    e.preventDefault();
    setExportTried(true);
    if (!exportFields.every(f => f.valid)) return;
    exportToGoogleAdsCSV();
    setExportDialogOpen(false);
  };

  if (isLoading) return <AdCopyValidatorSkeleton />;

  return (
    <div className="space-y-6">
      {/* Header */}
      <ToolPageHeader
        icon={FileText}
        title={t('adcopy.title')}
        description={t('adcopy.descLong')}
        iconColor="bg-primary/10 text-primary"
        accentGradient="from-primary to-primary/40"
      >
        {/* Auto-save indicator */}
        <Button
          variant="ghost"
          size="sm"
          onClick={toggleAutoSave}
          className={cn(
            "h-7 px-2 text-xs",
            autoSaveEnabled ? "text-primary" : "text-muted-foreground"
          )}
        >
          {isAutoSaving ? (
            <Loader2 className="h-3 w-3 mr-1 animate-spin" />
          ) : (
            <Clock className="h-3 w-3 mr-1" />
          )}
          {autoSaveEnabled ? t('adcopy.autoSaveOn') : t('adcopy.autoSaveOff')}
        </Button>
        {lastAutoSave && autoSaveEnabled && (
          <span className="text-xs text-muted-foreground hidden sm:inline">
            {t('adcopy.lastSaved')}: {lastAutoSave.toLocaleTimeString()}
          </span>
        )}
        <Dialog open={saveDialogOpen} onOpenChange={setSaveDialogOpen}>
          <DialogTrigger asChild>
            <Button variant="outline" size="sm">
              <Save className="h-4 w-4 mr-1" />
              {t('adcopy.saveDraft')}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('adcopy.saveDraft')}</DialogTitle>
              <DialogDescription>
                {t('adcopy.saveDraftDesc')}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <Input
                placeholder={t('adcopy.enterDraftName')}
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && saveDraft()}
              />
              {drafts.length > 0 && (
                <div className="text-sm text-muted-foreground">
                  {t('adcopy.existingDrafts')}: {drafts.map(d => d.name).join(', ')}
                </div>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setSaveDialogOpen(false)}>
                {t('adcopy.cancel')}
              </Button>
              <Button onClick={saveDraft}>
                <Save className="h-4 w-4 mr-1" />
                {t('adcopy.save')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={loadDialogOpen} onOpenChange={setLoadDialogOpen}>
          <DialogTrigger asChild>
            <Button variant="outline" size="sm">
              <FolderOpen className="h-4 w-4 mr-1" />
              {t('adcopy.loadDraft')}
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>{t('adcopy.loadDraft')}</DialogTitle>
              <DialogDescription>
                {t('adcopy.loadDraftDesc')}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2 py-4 max-h-[300px] overflow-y-auto">
              {drafts.length === 0 ? (
                <div className="text-center text-muted-foreground py-8">
                  {t('adcopy.noSavedDrafts')}
                </div>
              ) : (
                drafts.map(draft => (
                  <div
                    key={draft.id}
                    className="flex items-center justify-between p-3 border rounded-lg hover:bg-muted/50 transition-colors"
                  >
                    <div
                      className="flex-1 cursor-pointer"
                      onClick={() => loadDraft(draft)}
                    >
                      <div className="font-medium">{draft.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {t('adcopy.updated')}: {new Date(draft.updatedAt).toLocaleString()}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {draft.headlines.filter(h => h.text).length} {t('adcopy.headlines').toLowerCase()}, {draft.descriptions.filter(d => d.text).length} {t('adcopy.descriptions').toLowerCase()}
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive hover:text-destructive"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteDraft(draft.id);
                      }}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))
              )}
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={exportDialogOpen} onOpenChange={(open) => { setExportDialogOpen(open); setExportTried(false); }}>
          <DialogTrigger asChild>
            <Button variant="default" size="sm" disabled={!stats.isRSAReady}>
              <Download className="h-4 w-4 mr-1" />
              {t('adcopy.exportCsv')}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <form onSubmit={submitExport} noValidate>
              <DialogHeader>
                <DialogTitle>{t('adcopy.exportCsv')}</DialogTitle>
                <DialogDescription>{t('adcopy.exportDialogDesc')}</DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                {exportFields.map(field => {
                  const id = `adcopy-export-${field.key}`;
                  const showError = exportTried && !field.valid;
                  return (
                    <div key={field.key} className="space-y-1">
                      <label htmlFor={id} className="text-sm font-medium">{field.label}</label>
                      <Input
                        id={id}
                        type={field.type}
                        placeholder={field.type === 'url' ? 'https://' : undefined}
                        value={exportTarget[field.key]}
                        onChange={(e) => {
                          const { value } = e.target;
                          setExportTarget(prev => ({ ...prev, [field.key]: value }));
                        }}
                        aria-invalid={showError}
                        aria-describedby={showError ? `${id}-error` : undefined}
                      />
                      {showError && <p id={`${id}-error`} className="text-xs text-destructive">{field.error}</p>}
                    </div>
                  );
                })}
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setExportDialogOpen(false)}>
                  {t('adcopy.cancel')}
                </Button>
                <Button type="submit">
                  <Download className="h-4 w-4 mr-1" />
                  {t('adcopy.exportCsv')}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
        <Button variant="outline" size="sm" onClick={loadSample}>
          {t('adcopy.sample')}
        </Button>
        <Button variant="outline" size="sm" onClick={reset}>
          <RotateCcw className="h-4 w-4 mr-1" />
          {t('common.reset')}
        </Button>
      </ToolPageHeader>

      {/* Stats Bar */}
      <Card className="bg-muted/30">
        <CardContent>
          <div className="flex flex-wrap items-center gap-4 sm:gap-6">
            <div className="flex items-center gap-2">
              <Badge variant={stats.isRSAReady ? 'default' : 'secondary'} className="text-xs">
                {stats.isRSAReady ? (
                  <><CheckCircle2 className="h-3 w-3 mr-1" /> {t('adcopy.rsaReady')}</>
                ) : (
                  <><AlertCircle className="h-3 w-3 mr-1" /> {t('adcopy.notReady')}</>
                )}
              </Badge>
            </div>
            <Separator orientation="vertical" className="h-6 hidden sm:block" />
            <div className="flex gap-4 text-sm">
              <span>
                {t('adcopy.headlines')}: <strong className="text-primary">{stats.validHeadlines}</strong>/{stats.totalHeadlines} {t('adcopy.valid')}
              </span>
              <span>
                {t('adcopy.descriptions')}: <strong className="text-primary">{stats.validDescriptions}</strong>/{stats.totalDescriptions} {t('adcopy.valid')}
              </span>
            </div>
            <span>
              {t('adcopy.sitelinks')}: <strong className="text-primary">{stats.validSitelinks}</strong>/{stats.totalSitelinks} {t('adcopy.valid')}
            </span>
            <span>
              {t('adcopy.callouts')}: <strong className="text-primary">{stats.validCallouts}</strong>/{stats.totalCallouts} {t('adcopy.valid')}
            </span>
            <span>
              {t('adcopy.snippets')}: <strong className="text-primary">{stats.validSnippets}</strong>/{stats.totalSnippets} {t('adcopy.valid')}
            </span>
            <span>
              {t('adcopy.prices')}: <strong className="text-primary">{stats.validPrices}</strong>/{stats.totalPrices} {t('adcopy.valid')}
            </span>
            {(stats.invalidHeadlines > 0 || stats.invalidDescriptions > 0 || stats.invalidSitelinks > 0 || stats.invalidCallouts > 0 || stats.invalidSnippetValues > 0 || stats.invalidPrices > 0) && (
              <>
                <Separator orientation="vertical" className="h-6 hidden sm:block" />
                <span className="text-destructive text-sm">
                  {stats.invalidHeadlines + stats.invalidDescriptions + stats.invalidSitelinks + stats.invalidCallouts + stats.invalidSnippetValues + stats.invalidPrices} {t('adcopy.overLimit')}
                </span>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="editor" className="space-y-4">
        <TabsList>
          <TabsTrigger value="editor">{t('adcopy.editor')}</TabsTrigger>
          <TabsTrigger value="bulk">{t('adcopy.bulkImport')}</TabsTrigger>
          <TabsTrigger value="preview">{t('adcopy.adPreview')}</TabsTrigger>
        </TabsList>

        {/* Editor Tab */}
        <TabsContent value="editor" className="space-y-6">
          {/* Price Extension Validation Warning Alert */}
          {stats.invalidPrices > 0 && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
               <AlertTitle>{t('adcopy.priceCharLimitExceeded')}</AlertTitle>
              <AlertDescription>
                {t('adcopy.priceCharLimitDesc', { count: stats.invalidPrices, max: MAX_PRICE_HEADER_LENGTH })}
              </AlertDescription>
            </Alert>
          )}
          {/* Structured Snippet Validation Warning Alert */}
          {stats.invalidSnippetValues > 0 && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>{t('adcopy.snippetCharLimitExceeded')}</AlertTitle>
              <AlertDescription>
                {t('adcopy.snippetCharLimitDesc', { count: stats.invalidSnippetValues, max: MAX_SNIPPET_VALUE_LENGTH })}
              </AlertDescription>
            </Alert>
          )}
          {/* Callout Validation Warning Alert */}
          {stats.invalidCallouts > 0 && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>{t('adcopy.calloutCharLimitExceeded')}</AlertTitle>
              <AlertDescription>
                {t('adcopy.calloutCharLimitDesc', { count: stats.invalidCallouts, max: MAX_CALLOUT_LENGTH })}
              </AlertDescription>
            </Alert>
          )}
          {/* Sitelink Validation Warning Alert */}
          {stats.invalidSitelinks > 0 && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>{t('adcopy.sitelinkCharLimitExceeded')}</AlertTitle>
              <AlertDescription>
                {t('adcopy.sitelinkCharLimitDesc', { count: stats.invalidSitelinks, titleMax: MAX_SITELINK_TITLE_LENGTH, descMax: MAX_SITELINK_DESC_LENGTH })}
              </AlertDescription>
            </Alert>
          )}
          {/* Validation Warning Alert */}
          {(stats.invalidHeadlines > 0 || stats.invalidDescriptions > 0) && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>{t('adcopy.charLimitExceeded')}</AlertTitle>
              <AlertDescription>
                {stats.invalidHeadlines > 0 && (
                  <span>{t('adcopy.headlineCharLimitDesc', { count: stats.invalidHeadlines, max: MAX_HEADLINE_LENGTH })} </span>
                )}
                {stats.invalidDescriptions > 0 && (
                  <span>{t('adcopy.descCharLimitDesc', { count: stats.invalidDescriptions, max: MAX_DESCRIPTION_LENGTH })} </span>
                )}
                {t('adcopy.shortenForValid')}
              </AlertDescription>
            </Alert>
          )}

          <div className="grid lg:grid-cols-2 gap-6">
            {/* Headlines */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>{t('adcopy.headlines')}</CardTitle>
                    <CardDescription>{t('adcopy.headlineMaxDesc', { max: MAX_HEADLINE_LENGTH, maxItems: MAX_HEADLINES })}</CardDescription>
                  </div>
                  <Button variant="outline" size="sm" onClick={addHeadline} disabled={headlines.length >= MAX_HEADLINES}>
                    <Plus className="h-4 w-4 mr-1" /> {t('adcopy.add')}
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {headlines.map((headline, index) => {
                  const validation = headlineValidation[index];
                  return (
                    <div key={headline.id} className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground w-6">H{index + 1}</span>
                        <div className="flex-1 relative">
                          <Input
                            value={headline.text}
                            onChange={(e) => updateHeadline(headline.id, e.target.value)}
                            placeholder={`Headline ${index + 1}`}
                            className={cn(
                              "pr-16",
                              validation.isOverLimit && "border-destructive focus-visible:ring-destructive"
                            )}
                          />
                          <span className={cn(
                            "absolute right-3 top-1/2 -translate-y-1/2 text-xs",
                            validation.isOverLimit ? "text-destructive font-medium" : "text-muted-foreground"
                          )}>
                            {validation.length}/{MAX_HEADLINE_LENGTH}
                          </span>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          onClick={() => removeHeadline(headline.id)}
                          disabled={headlines.length <= 3}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                      {validation.isOverLimit && (
                        <p className="text-xs text-destructive pl-8">
                          {t('adcopy.exceedsLimitBy', { count: validation.length - MAX_HEADLINE_LENGTH })}
                        </p>
                      )}
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            {/* Descriptions */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>{t('adcopy.descriptions')}</CardTitle>
                    <CardDescription>{t('adcopy.descMaxDesc', { max: MAX_DESCRIPTION_LENGTH, maxItems: MAX_DESCRIPTIONS })}</CardDescription>
                  </div>
                  <Button variant="outline" size="sm" onClick={addDescription} disabled={descriptions.length >= MAX_DESCRIPTIONS}>
                    <Plus className="h-4 w-4 mr-1" /> {t('adcopy.add')}
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {descriptions.map((description, index) => {
                  const validation = descriptionValidation[index];
                  return (
                    <div key={description.id} className="space-y-1">
                      <div className="flex items-start gap-2">
                        <span className="text-xs text-muted-foreground w-6 mt-2.5">D{index + 1}</span>
                        <div className="flex-1 relative">
                          <Textarea
                            value={description.text}
                            onChange={(e) => updateDescription(description.id, e.target.value)}
                            placeholder={`Description ${index + 1}`}
                            rows={2}
                            className={cn(
                              validation.isOverLimit && "border-destructive focus-visible:ring-destructive"
                            )}
                          />
                          <span className={cn(
                            "absolute right-3 bottom-2 text-xs",
                            validation.isOverLimit ? "text-destructive font-medium" : "text-muted-foreground"
                          )}>
                            {validation.length}/{MAX_DESCRIPTION_LENGTH}
                          </span>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive mt-1"
                          onClick={() => removeDescription(description.id)}
                          disabled={descriptions.length <= 2}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                      {validation.isOverLimit && (
                        <p className="text-xs text-destructive pl-8">
                          {t('adcopy.exceedsLimitBy', { count: validation.length - MAX_DESCRIPTION_LENGTH })}
                        </p>
                      )}
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </div>

          {/* Sitelink Extensions */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Link className="h-5 w-5" />
                    {t('adcopy.sitelinkExtensions')}
                  </CardTitle>
                  <CardDescription>{t('adcopy.sitelinkMaxDesc', { titleMax: MAX_SITELINK_TITLE_LENGTH, descMax: MAX_SITELINK_DESC_LENGTH })}</CardDescription>
                </div>
                <Button variant="outline" size="sm" onClick={addSitelink} disabled={sitelinks.length >= MAX_SITELINKS}>
                  <Plus className="h-4 w-4 mr-1" /> {t('adcopy.add')}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {sitelinks.map((sitelink, index) => {
                const validation = sitelinkValidation[index];
                const hasError = validation.isTitleOverLimit || validation.isDesc1OverLimit || validation.isDesc2OverLimit;
                return (
                  <div key={sitelink.id} className={cn(
                    "p-4 rounded-lg border space-y-3",
                    hasError ? "border-destructive/50 bg-destructive/5" : "border-border"
                  )}>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">{t('adcopy.sitelinks')} {index + 1}</span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        onClick={() => removeSitelink(sitelink.id)}
                        disabled={sitelinks.length <= 2}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                    
                    {/* Title */}
                    <div className="space-y-1">
                      <label className="text-xs text-muted-foreground">{t('adcopy.linkText')}</label>
                      <div className="relative">
                        <Input
                          value={sitelink.title}
                          onChange={(e) => updateSitelink(sitelink.id, 'title', e.target.value)}
                          placeholder="e.g., Shop Now"
                          className={cn(
                            "pr-16",
                            validation.isTitleOverLimit && "border-destructive focus-visible:ring-destructive"
                          )}
                        />
                        <span className={cn(
                          "absolute right-3 top-1/2 -translate-y-1/2 text-xs",
                          validation.isTitleOverLimit ? "text-destructive font-medium" : "text-muted-foreground"
                        )}>
                          {validation.titleLength}/{MAX_SITELINK_TITLE_LENGTH}
                        </span>
                      </div>
                      {validation.isTitleOverLimit && (
                        <p className="text-xs text-destructive">
                          {t('adcopy.exceedsLimitBy', { count: validation.titleLength - MAX_SITELINK_TITLE_LENGTH })}
                        </p>
                      )}
                    </div>

                    {/* Description Lines */}
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs text-muted-foreground">{t('adcopy.descLine1')}</label>
                        <div className="relative">
                          <Input
                            value={sitelink.description1}
                            onChange={(e) => updateSitelink(sitelink.id, 'description1', e.target.value)}
                            placeholder="e.g., Browse our collection"
                            className={cn(
                              "pr-14",
                              validation.isDesc1OverLimit && "border-destructive focus-visible:ring-destructive"
                            )}
                          />
                          <span className={cn(
                            "absolute right-3 top-1/2 -translate-y-1/2 text-xs",
                            validation.isDesc1OverLimit ? "text-destructive font-medium" : "text-muted-foreground"
                          )}>
                            {validation.desc1Length}/{MAX_SITELINK_DESC_LENGTH}
                          </span>
                        </div>
                        {validation.isDesc1OverLimit && (
                          <p className="text-xs text-destructive">
                            {t('adcopy.exceedsLimitBy', { count: validation.desc1Length - MAX_SITELINK_DESC_LENGTH })}
                          </p>
                        )}
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs text-muted-foreground">{t('adcopy.descLine2')}</label>
                        <div className="relative">
                          <Input
                            value={sitelink.description2}
                            onChange={(e) => updateSitelink(sitelink.id, 'description2', e.target.value)}
                            placeholder="e.g., Find your perfect item"
                            className={cn(
                              "pr-14",
                              validation.isDesc2OverLimit && "border-destructive focus-visible:ring-destructive"
                            )}
                          />
                          <span className={cn(
                            "absolute right-3 top-1/2 -translate-y-1/2 text-xs",
                            validation.isDesc2OverLimit ? "text-destructive font-medium" : "text-muted-foreground"
                          )}>
                            {validation.desc2Length}/{MAX_SITELINK_DESC_LENGTH}
                          </span>
                        </div>
                        {validation.isDesc2OverLimit && (
                          <p className="text-xs text-destructive">
                            {t('adcopy.exceedsLimitBy', { count: validation.desc2Length - MAX_SITELINK_DESC_LENGTH })}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          {/* Callout Extensions */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <MessageSquare className="h-5 w-5" />
                    {t('adcopy.calloutExtensions')}
                  </CardTitle>
                  <CardDescription>{t('adcopy.calloutExtensionsDesc', { max: MAX_CALLOUT_LENGTH, maxItems: MAX_CALLOUTS })}</CardDescription>
                </div>
                <Button variant="outline" size="sm" onClick={addCallout} disabled={callouts.length >= MAX_CALLOUTS}>
                <Plus className="h-4 w-4 mr-1" /> {t('adcopy.add')}
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {callouts.map((callout, index) => {
                  const validation = calloutValidation[index];
                  return (
                    <div key={callout.id} className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground w-5">C{index + 1}</span>
                        <div className="flex-1 relative">
                          <Input
                            value={callout.text}
                            onChange={(e) => updateCallout(callout.id, e.target.value)}
                            placeholder={`Callout ${index + 1}`}
                            className={cn(
                              "pr-14",
                              validation.isOverLimit && "border-destructive focus-visible:ring-destructive"
                            )}
                          />
                          <span className={cn(
                            "absolute right-3 top-1/2 -translate-y-1/2 text-xs",
                            validation.isOverLimit ? "text-destructive font-medium" : "text-muted-foreground"
                          )}>
                            {validation.length}/{MAX_CALLOUT_LENGTH}
                          </span>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          onClick={() => removeCallout(callout.id)}
                          disabled={callouts.length <= 4}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                      {validation.isOverLimit && (
                        <p className="text-xs text-destructive pl-7">
                          {t('adcopy.exceedsLimitBy', { count: validation.length - MAX_CALLOUT_LENGTH })}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Structured Snippet Extensions */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <List className="h-5 w-5" />
                    {t('adcopy.structuredSnippets')}
                  </CardTitle>
                  <CardDescription>{t('adcopy.snippetExtensionsDesc', { min: MIN_SNIPPET_VALUES, max: MAX_SNIPPET_VALUES, charMax: MAX_SNIPPET_VALUE_LENGTH })}</CardDescription>
                </div>
                <Button variant="outline" size="sm" onClick={addSnippet} disabled={snippets.length >= 2}>
                  <Plus className="h-4 w-4 mr-1" /> {t('adcopy.addSnippet')}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {snippets.map((snippet, snippetIndex) => {
                const validation = snippetValidation[snippetIndex];
                return (
                  <div key={snippet.id} className={cn(
                    "p-4 rounded-lg border space-y-3",
                    validation.hasInvalidValues ? "border-destructive/50 bg-destructive/5" : "border-border"
                  )}>
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3 flex-1">
                        <span className="text-sm font-medium whitespace-nowrap">{t('adcopy.snippets')} {snippetIndex + 1}</span>
                        <Select value={snippet.header} onValueChange={(value) => updateSnippetHeader(snippet.id, value)}>
                          <SelectTrigger className="w-48">
                            <SelectValue placeholder={t('adcopy.selectHeader')} />
                          </SelectTrigger>
                          <SelectContent>
                            {SNIPPET_HEADERS.map((header) => (
                              <SelectItem key={header} value={header}>{header}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        onClick={() => removeSnippet(snippet.id)}
                        disabled={snippets.length <= 1}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-xs text-muted-foreground">{t('adcopy.valuesLabel', { valid: validation.validValues, total: snippet.values.length, min: MIN_SNIPPET_VALUES })}</label>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => addSnippetValue(snippet.id)}
                          disabled={snippet.values.length >= MAX_SNIPPET_VALUES}
                          className="h-7 text-xs"
                        >
                          <Plus className="h-3 w-3 mr-1" /> {t('adcopy.addValue')}
                        </Button>
                      </div>
                      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {snippet.values.map((value, valueIndex) => {
                          const valueValidation = validation.valueValidations[valueIndex];
                          return (
                            <div key={valueIndex} className="space-y-1">
                              <div className="flex items-center gap-1">
                                <div className="flex-1 relative">
                                  <Input
                                    value={value}
                                    onChange={(e) => updateSnippetValue(snippet.id, valueIndex, e.target.value)}
                                    placeholder={`Value ${valueIndex + 1}`}
                                    className={cn(
                                      "pr-14 h-9",
                                      valueValidation.isOverLimit && "border-destructive focus-visible:ring-destructive"
                                    )}
                                  />
                                  <span className={cn(
                                    "absolute right-3 top-1/2 -translate-y-1/2 text-xs",
                                    valueValidation.isOverLimit ? "text-destructive font-medium" : "text-muted-foreground"
                                  )}>
                                    {valueValidation.length}/{MAX_SNIPPET_VALUE_LENGTH}
                                  </span>
                                </div>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-muted-foreground hover:text-destructive flex-shrink-0"
                                  onClick={() => removeSnippetValue(snippet.id, valueIndex)}
                                  disabled={snippet.values.length <= MIN_SNIPPET_VALUES}
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              </div>
                              {valueValidation.isOverLimit && (
                                <p className="text-xs text-destructive">
                                  {t('adcopy.exceedsBy', { count: valueValidation.length - MAX_SNIPPET_VALUE_LENGTH })}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          {/* Price Extensions */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <DollarSign className="h-5 w-5" />
                    {t('adcopy.priceExtensions')}
                  </CardTitle>
                  <CardDescription>{t('adcopy.priceExtensionsDesc', { max: MAX_PRICE_HEADER_LENGTH, maxItems: MAX_PRICES })}</CardDescription>
                </div>
                <Button variant="outline" size="sm" onClick={addPrice} disabled={prices.length >= MAX_PRICES}>
                  <Plus className="h-4 w-4 mr-1" /> {t('adcopy.add')}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {prices.map((price, index) => {
                const validation = priceValidation[index];
                const hasError = validation.isHeaderOverLimit || validation.isDescOverLimit;
                return (
                  <div key={price.id} className={cn(
                    "p-3 rounded-lg border",
                    hasError ? "border-destructive/50 bg-destructive/5" : "border-border"
                  )}>
                    <div className="flex items-start gap-3">
                      <span className="text-xs text-muted-foreground w-5 mt-2.5">P{index + 1}</span>
                      <div className="flex-1 grid sm:grid-cols-4 gap-2">
                        {/* Header */}
                        <div className="space-y-1">
                          <label className="text-xs text-muted-foreground">{t('adcopy.header')}</label>
                          <div className="relative">
                            <Input
                              value={price.header}
                              onChange={(e) => updatePrice(price.id, 'header', e.target.value)}
                              placeholder="e.g., Basic Plan"
                              className={cn(
                                "pr-14 h-9",
                                validation.isHeaderOverLimit && "border-destructive focus-visible:ring-destructive"
                              )}
                            />
                            <span className={cn(
                              "absolute right-2 top-1/2 -translate-y-1/2 text-xs",
                              validation.isHeaderOverLimit ? "text-destructive font-medium" : "text-muted-foreground"
                            )}>
                              {validation.headerLength}/{MAX_PRICE_HEADER_LENGTH}
                            </span>
                          </div>
                          {validation.isHeaderOverLimit && (
                            <p className="text-xs text-destructive">{t('adcopy.overBy', { count: validation.headerLength - MAX_PRICE_HEADER_LENGTH })}</p>
                          )}
                        </div>
                        
                        {/* Price */}
                        <div className="space-y-1">
                          <label className="text-xs text-muted-foreground">{t('adcopy.price')}</label>
                          <Input
                            value={price.price}
                            onChange={(e) => updatePrice(price.id, 'price', e.target.value)}
                            placeholder="e.g., $9.99"
                            className="h-9"
                          />
                        </div>
                        
                        {/* Unit */}
                        <div className="space-y-1">
                          <label className="text-xs text-muted-foreground">{t('adcopy.unit')}</label>
                          <Select value={price.unit} onValueChange={(value) => updatePrice(price.id, 'unit', value)}>
                            <SelectTrigger className="h-9">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {PRICE_UNITS.map((unit) => (
                                <SelectItem key={unit} value={unit}>{unit}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        
                        {/* Description */}
                        <div className="space-y-1">
                          <label className="text-xs text-muted-foreground">{t('adcopy.description')}</label>
                          <div className="relative">
                            <Input
                              value={price.description}
                              onChange={(e) => updatePrice(price.id, 'description', e.target.value)}
                              placeholder="e.g., For individuals"
                              className={cn(
                                "pr-14 h-9",
                                validation.isDescOverLimit && "border-destructive focus-visible:ring-destructive"
                              )}
                            />
                            <span className={cn(
                              "absolute right-2 top-1/2 -translate-y-1/2 text-xs",
                              validation.isDescOverLimit ? "text-destructive font-medium" : "text-muted-foreground"
                            )}>
                              {validation.descLength}/{MAX_PRICE_DESC_LENGTH}
                            </span>
                          </div>
                          {validation.isDescOverLimit && (
                            <p className="text-xs text-destructive">{t('adcopy.overBy', { count: validation.descLength - MAX_PRICE_DESC_LENGTH })}</p>
                          )}
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive mt-5"
                        onClick={() => removePrice(price.id)}
                        disabled={prices.length <= 3}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          {/* Copy Button */}
          <div className="flex justify-end">
            <Button onClick={copyAllValid} disabled={stats.validHeadlines === 0 && stats.validDescriptions === 0}>
              <Copy className="h-4 w-4 mr-2" />
              Copy Valid Ad Copy
            </Button>
          </div>
        </TabsContent>

        {/* Bulk Import Tab */}
        <TabsContent value="bulk" className="space-y-6">
          <div className="grid lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>{t('adcopy.bulkHeadlines')}</CardTitle>
                <CardDescription>{t('adcopy.bulkHeadlinesDesc', { max: MAX_HEADLINES })}</CardDescription>
              </CardHeader>
              <CardContent>
                <Textarea
                  value={bulkHeadlines}
                  onChange={(e) => setBulkHeadlines(e.target.value)}
                  placeholder="Headline 1&#10;Headline 2&#10;Headline 3"
                  rows={8}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t('adcopy.bulkDescriptions')}</CardTitle>
                <CardDescription>{t('adcopy.bulkDescriptionsDesc', { max: MAX_DESCRIPTIONS })}</CardDescription>
              </CardHeader>
              <CardContent>
                <Textarea
                  value={bulkDescriptions}
                  onChange={(e) => setBulkDescriptions(e.target.value)}
                  placeholder="Description 1&#10;Description 2"
                  rows={8}
                />
              </CardContent>
            </Card>
          </div>

          <div className="flex justify-end">
            <Button onClick={importBulk}>
              {t('adcopy.importToEditor')}
            </Button>
          </div>
        </TabsContent>

        {/* Ad Preview Tab */}
        <TabsContent value="preview" className="space-y-6">
          {/* Main RSA Preview Card */}
          <Card>
            <CardHeader>
              <CardTitle>{t('adcopy.googleSearchAdPreview')}</CardTitle>
              <CardDescription>{t('adcopy.googleSearchAdPreviewDesc')}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="max-w-2xl space-y-6">
                {/* Desktop Preview */}
                <div className="border rounded-lg p-4 bg-background">
                  <p className="text-xs text-muted-foreground mb-3">{t('adcopy.desktopPreview')}</p>
                  <div className="space-y-2">
                    {/* Ad Header */}
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="px-1.5 py-0.5 bg-primary/10 text-primary border border-primary/20 rounded text-[10px] font-medium">{t('adcopy.sponsored')}</span>
                      <span>www.example.com</span>
                    </div>
                    
                    {/* Headlines */}
                    <h3 className="text-xl text-primary font-medium leading-snug hover:underline cursor-pointer">
                      {headlineValidation
                        .filter(h => h.isValid)
                        .slice(0, 3)
                        .map(h => h.text)
                        .join(' | ') || t('adcopy.headlinesAppearHere')}
                    </h3>
                    
                    {/* Descriptions */}
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {descriptionValidation
                        .filter(d => d.isValid)
                        .slice(0, 2)
                        .map(d => d.text)
                        .join(' ') || t('adcopy.descriptionsAppearHere')}
                    </p>

                    {/* Sitelinks Preview */}
                    {sitelinkValidation.filter(s => s.isComplete).length > 0 && (
                      <div className="pt-2 border-t mt-3">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          {sitelinkValidation
                            .filter(s => s.isComplete)
                            .slice(0, 4)
                            .map((s, i) => (
                              <div key={i} className="space-y-0.5">
                                <p className="text-sm text-primary font-medium hover:underline cursor-pointer truncate">
                                  {s.title}
                                </p>
                                {(s.description1 || s.description2) && (
                                  <p className="text-xs text-muted-foreground line-clamp-2">
                                    {[s.description1, s.description2].filter(Boolean).join(' · ')}
                                  </p>
                                )}
                              </div>
                            ))}
                        </div>
                      </div>
                    )}

                    {/* Callouts Preview */}
                    {calloutValidation.filter(c => c.isValid).length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-2 text-xs text-muted-foreground">
                        {calloutValidation
                          .filter(c => c.isValid)
                          .slice(0, 10)
                          .map((c, i) => (
                            <span key={i} className="flex items-center gap-1">
                              <span className="text-muted-foreground/50">✓</span>
                              {c.text}
                            </span>
                          ))}
                      </div>
                    )}

                    {/* Structured Snippets Preview */}
                    {snippetValidation.filter(s => s.isComplete).length > 0 && (
                      <div className="pt-2 text-xs text-muted-foreground space-y-1">
                        {snippetValidation
                          .filter(s => s.isComplete)
                          .map((s, i) => (
                            <p key={i}>
                              <span className="font-medium">{s.header}:</span>{' '}
                              {s.valueValidations
                                .filter(v => v.isValid)
                                .map(v => v.text)
                                .join(', ')}
                            </p>
                          ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Mobile Preview */}
                <div className="border rounded-lg p-4 bg-background max-w-sm">
                  <p className="text-xs text-muted-foreground mb-3">{t('adcopy.mobilePreview')}</p>
                  <div className="space-y-2">
                    {/* Ad Header */}
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="px-1.5 py-0.5 bg-primary/10 text-primary border border-primary/20 rounded text-[10px] font-medium">{t('adcopy.sponsored')}</span>
                      <span>example.com</span>
                    </div>
                    
                    {/* Headlines */}
                    <h3 className="text-base text-primary font-medium leading-snug">
                      {headlineValidation
                        .filter(h => h.isValid)
                        .slice(0, 2)
                        .map(h => h.text)
                        .join(' | ') || t('adcopy.headlinesHere')}
                    </h3>
                    
                    {/* Descriptions */}
                    <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">
                      {descriptionValidation
                        .filter(d => d.isValid)
                        .slice(0, 1)
                        .map(d => d.text)
                        .join(' ') || t('adcopy.descriptionHere')}
                    </p>

                    {/* Sitelinks Preview (Mobile - horizontal scroll) */}
                    {sitelinkValidation.filter(s => s.isComplete).length > 0 && (
                      <div className="pt-2 border-t mt-2">
                        <div className="flex gap-2 overflow-x-auto pb-1">
                          {sitelinkValidation
                            .filter(s => s.isComplete)
                            .slice(0, 4)
                            .map((s, i) => (
                              <span key={i} className="text-xs text-primary font-medium whitespace-nowrap px-2 py-1 bg-muted/50 rounded hover:underline cursor-pointer">
                                {s.title}
                              </span>
                            ))}
                        </div>
                      </div>
                    )}

                    {/* Callouts Preview (Mobile) */}
                    {calloutValidation.filter(c => c.isValid).length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1 text-[10px] text-muted-foreground">
                        {calloutValidation
                          .filter(c => c.isValid)
                          .slice(0, 6)
                          .map((c, i) => (
                            <span key={i}>{c.text}</span>
                          ))
                          .reduce((prev, curr, i) => (
                            i === 0 ? [curr] : [...prev, <span key={`sep-${i}`} className="text-muted-foreground/40">·</span>, curr]
                          ), [] as React.ReactNode[])}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Price Extensions Preview */}
          {priceValidation.filter(p => p.isComplete).length >= 3 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <DollarSign className="h-5 w-5" />
                  {t('adcopy.priceExtensionsPreview')}
                </CardTitle>
                <CardDescription>{t('adcopy.pricePreviewDesc')}</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="border rounded-lg p-4 bg-background">
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                    {priceValidation
                      .filter(p => p.isComplete)
                      .slice(0, 8)
                      .map((p, i) => (
                        <div key={i} className="p-3 border rounded-lg bg-muted/30 hover:bg-muted/50 cursor-pointer transition-colors">
                          <p className="text-sm font-medium text-primary truncate">{p.header}</p>
                          <p className="text-lg font-bold mt-1">
                            {p.price}
                            {p.unit !== 'None' && <span className="text-xs font-normal text-muted-foreground ml-1">{p.unit}</span>}
                          </p>
                          {p.description && (
                            <p className="text-xs text-muted-foreground mt-1 line-clamp-1">{p.description}</p>
                          )}
                        </div>
                      ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* All Extensions Summary */}
          <Card>
            <CardHeader>
              <CardTitle>{t('adcopy.extensionsSummary')}</CardTitle>
              <CardDescription>{t('adcopy.extensionsSummaryDesc')}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {/* Headlines Summary */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="font-medium text-sm">{t('adcopy.headlines')}</h4>
                    <Badge variant={stats.validHeadlines >= 3 ? 'default' : 'secondary'} className="text-xs">
                      {stats.validHeadlines}/{stats.totalHeadlines}
                    </Badge>
                  </div>
                  <ul className="space-y-1 text-sm">
                    {headlineValidation.slice(0, 5).map((h, i) => (
                      <li key={h.id} className="flex items-center gap-2">
                        {h.isValid ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-accent flex-shrink-0" />
                        ) : h.isEmpty ? (
                          <span className="h-3.5 w-3.5 rounded-full border-2 border-muted-foreground/30 flex-shrink-0" />
                        ) : (
                          <AlertCircle className="h-3.5 w-3.5 text-destructive flex-shrink-0" />
                        )}
                        <span className={cn("truncate", h.isOverLimit && "text-destructive")}>
                          {h.text || `H${i + 1}`} <span className="text-muted-foreground text-xs">({h.length}/{MAX_HEADLINE_LENGTH})</span>
                        </span>
                      </li>
                    ))}
                    {headlineValidation.length > 5 && (
                      <li className="text-xs text-muted-foreground pl-5">{t('adcopy.more', { count: headlineValidation.length - 5 })}</li>
                    )}
                  </ul>
                </div>

                {/* Descriptions Summary */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="font-medium text-sm">{t('adcopy.descriptions')}</h4>
                    <Badge variant={stats.validDescriptions >= 2 ? 'default' : 'secondary'} className="text-xs">
                      {stats.validDescriptions}/{stats.totalDescriptions}
                    </Badge>
                  </div>
                  <ul className="space-y-1 text-sm">
                    {descriptionValidation.map((d, i) => (
                      <li key={d.id} className="flex items-center gap-2">
                        {d.isValid ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-accent flex-shrink-0" />
                        ) : d.isEmpty ? (
                          <span className="h-3.5 w-3.5 rounded-full border-2 border-muted-foreground/30 flex-shrink-0" />
                        ) : (
                          <AlertCircle className="h-3.5 w-3.5 text-destructive flex-shrink-0" />
                        )}
                        <span className={cn("truncate", d.isOverLimit && "text-destructive")}>
                          {d.text ? d.text.substring(0, 30) + (d.text.length > 30 ? '...' : '') : `D${i + 1}`}
                          <span className="text-muted-foreground text-xs ml-1">({d.length}/{MAX_DESCRIPTION_LENGTH})</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Sitelinks Summary */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="font-medium text-sm flex items-center gap-1">
                      <Link className="h-3.5 w-3.5" />
                      {t('adcopy.sitelinks')}
                    </h4>
                    <Badge variant={stats.validSitelinks >= 2 ? 'default' : 'secondary'} className="text-xs">
                      {stats.validSitelinks}/{stats.totalSitelinks}
                    </Badge>
                  </div>
                  <ul className="space-y-1 text-sm">
                    {sitelinkValidation.map((s, i) => (
                      <li key={s.id} className="flex items-center gap-2">
                        {s.isComplete ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-accent flex-shrink-0" />
                        ) : s.isTitleEmpty ? (
                          <span className="h-3.5 w-3.5 rounded-full border-2 border-muted-foreground/30 flex-shrink-0" />
                        ) : (
                          <AlertCircle className="h-3.5 w-3.5 text-destructive flex-shrink-0" />
                        )}
                        <span className="truncate">{s.title || `Sitelink ${i + 1}`}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Callouts Summary */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="font-medium text-sm flex items-center gap-1">
                      <MessageSquare className="h-3.5 w-3.5" />
                      {t('adcopy.callouts')}
                    </h4>
                    <Badge variant={stats.validCallouts >= 4 ? 'default' : 'secondary'} className="text-xs">
                      {stats.validCallouts}/{stats.totalCallouts}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {calloutValidation.map((c, i) => (
                      <span
                        key={c.id}
                        className={cn(
                          "text-xs px-2 py-0.5 rounded-full",
                          c.isValid ? "bg-accent/10 text-accent" :
                          c.isEmpty ? "bg-muted text-muted-foreground" :
                          "bg-destructive/10 text-destructive"
                        )}
                      >
                        {c.text || `C${i + 1}`}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Structured Snippets Summary */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="font-medium text-sm flex items-center gap-1">
                      <List className="h-3.5 w-3.5" />
                      {t('adcopy.snippets')}
                    </h4>
                    <Badge variant={stats.validSnippets >= 1 ? 'default' : 'secondary'} className="text-xs">
                      {stats.validSnippets}/{stats.totalSnippets}
                    </Badge>
                  </div>
                  <ul className="space-y-1 text-sm">
                    {snippetValidation.map((s) => (
                      <li key={s.id} className="flex items-center gap-2">
                        {s.isComplete ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-accent flex-shrink-0" />
                        ) : (
                          <AlertCircle className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />
                        )}
                        <span className="truncate">
                          {s.header}: {s.validValues}/{s.valueValidations.length} {t('adcopy.values')}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Prices Summary */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="font-medium text-sm flex items-center gap-1">
                      <DollarSign className="h-3.5 w-3.5" />
                      {t('adcopy.prices')}
                    </h4>
                    <Badge variant={stats.validPrices >= 3 ? 'default' : 'secondary'} className="text-xs">
                      {stats.validPrices}/{stats.totalPrices}
                    </Badge>
                  </div>
                  <ul className="space-y-1 text-sm">
                    {priceValidation.slice(0, 4).map((p, i) => (
                      <li key={p.id} className="flex items-center gap-2">
                        {p.isComplete ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-accent flex-shrink-0" />
                        ) : p.isHeaderEmpty ? (
                          <span className="h-3.5 w-3.5 rounded-full border-2 border-muted-foreground/30 flex-shrink-0" />
                        ) : (
                          <AlertCircle className="h-3.5 w-3.5 text-destructive flex-shrink-0" />
                        )}
                        <span className="truncate">
                          {p.header || `Price ${i + 1}`}
                          {p.price && <span className="text-muted-foreground ml-1">({p.price})</span>}
                        </span>
                      </li>
                    ))}
                    {priceValidation.length > 4 && (
                      <li className="text-xs text-muted-foreground pl-5">{t('adcopy.more', { count: priceValidation.length - 4 })}</li>
                    )}
                  </ul>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
