import React, { useState, useEffect, useRef } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  Camera,
  Keyboard,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  Upload,
  SwitchCamera,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { attendanceApi } from '../../services/api';
import confetti from 'canvas-confetti';

export const QRScanner = ({ eventId, onCheckInSuccess }) => {
  const [scanMode, setScanMode] = useState('camera'); // 'camera' | 'upload' | 'manual'
  const [manualCode, setManualCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  const [cameras, setCameras] = useState([]);
  const [selectedCameraId, setSelectedCameraId] = useState('');
  const [lastResult, setLastResult] = useState(null);
  const [fileScanning, setFileScanning] = useState(false);

  const html5QrCodeRef = useRef(null);
  const fileInputRef = useRef(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      stopCamera();
    };
  }, []);

  // Safe camera stop
  const stopCamera = async () => {
    if (html5QrCodeRef.current) {
      try {
        if (html5QrCodeRef.current.isScanning) {
          await html5QrCodeRef.current.stop();
        }
        html5QrCodeRef.current.clear();
      } catch (err) {
        console.warn('Silent stop error on QR scanner:', err);
      }
      if (isMountedRef.current) {
        setCameraActive(false);
      }
    }
  };

  // Safe camera start with tiered fallbacks
  const startCamera = async (targetCameraId = null) => {
    if (cameraStarting) return;
    setCameraStarting(true);
    setCameraError(null);

    try {
      // 1. Stop any currently active scanning session
      await stopCamera();

      // Ensure reader container element is mounted
      const container = document.getElementById('qr-reader-container');
      if (!container) {
        throw new Error('Scanner viewport container not found in DOM.');
      }

      if (!html5QrCodeRef.current) {
        html5QrCodeRef.current = new Html5Qrcode('qr-reader-container');
      }

      // Enumerate available video inputs
      let availableCameras = [];
      try {
        availableCameras = await Html5Qrcode.getCameras();
        if (isMountedRef.current && availableCameras && availableCameras.length > 0) {
          setCameras(availableCameras);
        }
      } catch (enumErr) {
        console.warn('Could not enumerate cameras prior to permission:', enumErr);
      }

      const qrConfig = {
        fps: 10,
        qrbox: (viewfinderWidth, viewfinderHeight) => {
          const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
          const size = Math.floor(minEdge * 0.75);
          return { width: Math.max(180, size), height: Math.max(180, size) };
        },
        aspectRatio: 1.0,
      };

      const handleScanSuccess = async (decodedText) => {
        if (!decodedText) return;
        await processCheckIn({ qr_token: decodedText });

        // Temporarily pause scanner to avoid multi-fire on same badge
        if (html5QrCodeRef.current && html5QrCodeRef.current.isScanning) {
          try {
            html5QrCodeRef.current.pause();
            setTimeout(() => {
              try {
                if (html5QrCodeRef.current && html5QrCodeRef.current.isScanning) {
                  html5QrCodeRef.current.resume();
                }
              } catch (e) {}
            }, 2500);
          } catch (e) {}
        }
      };

      const handleScanError = () => {
        // Suppress per-frame scan misses
      };

      let started = false;
      const chosenId = targetCameraId || selectedCameraId;

      // Tier 1: User explicitly chose a camera or we have a device ID
      if (chosenId) {
        try {
          await html5QrCodeRef.current.start(chosenId, qrConfig, handleScanSuccess, handleScanError);
          started = true;
        } catch (errExplicit) {
          console.warn('Explicit camera ID start failed, falling back...', errExplicit);
        }
      }

      // Tier 2: Try first discovered camera ID from getCameras()
      if (!started && availableCameras && availableCameras.length > 0) {
        // Prefer back camera if found in labels, otherwise first camera
        const backCam = availableCameras.find(
          (c) => c.label && /back|rear|environment/i.test(c.label)
        );
        const autoCam = backCam || availableCameras[0];
        if (isMountedRef.current) {
          setSelectedCameraId(autoCam.id);
        }
        try {
          await html5QrCodeRef.current.start(autoCam.id, qrConfig, handleScanSuccess, handleScanError);
          started = true;
        } catch (errAuto) {
          console.warn('Auto camera device ID start failed, trying constraints...', errAuto);
        }
      }

      // Tier 3: Try environment facingMode (mobile rear camera)
      if (!started) {
        try {
          await html5QrCodeRef.current.start(
            { facingMode: 'environment' },
            qrConfig,
            handleScanSuccess,
            handleScanError
          );
          started = true;
        } catch (errEnv) {
          console.warn('Environment facingMode failed (typical on laptop/webcam). Trying user facingMode...', errEnv);

          // Tier 4: Try user facingMode (laptop webcams, front cameras)
          try {
            await html5QrCodeRef.current.start(
              { facingMode: 'user' },
              qrConfig,
              handleScanSuccess,
              handleScanError
            );
            started = true;
          } catch (errUser) {
            console.warn('User facingMode failed. Trying any default camera...', errUser);

            // Tier 5: Generic video constraint
            await html5QrCodeRef.current.start(
              true,
              qrConfig,
              handleScanSuccess,
              handleScanError
            );
            started = true;
          }
        }
      }

      if (isMountedRef.current) {
        setCameraActive(true);
        setCameraError(null);

        // Re-query camera list now that permissions are explicitly granted
        try {
          const freshCameras = await Html5Qrcode.getCameras();
          if (freshCameras && freshCameras.length > 0) {
            setCameras(freshCameras);
          }
        } catch (e) {}
      }
    } catch (err) {
      console.error('All camera initialization tiers failed:', err);
      if (isMountedRef.current) {
        let friendlyMsg = 'Unable to access your camera.';
        if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
          friendlyMsg =
            'Camera permission was blocked. Please click the camera/lock icon in your browser URL bar, set Camera to "Allow", and click "Retry Camera".';
        } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
          friendlyMsg =
            'No physical webcam or camera device was found on this computer. You can upload an image of the ticket QR code or type the code manually below.';
        } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
          friendlyMsg =
            'Camera is already in use by another application (Zoom, Teams, or another tab). Please close other apps using the camera and retry.';
        } else {
          friendlyMsg = `Camera error: ${err.message || 'Check camera connection and browser permissions.'}`;
        }
        setCameraError(friendlyMsg);
        setCameraActive(false);
      }
    } finally {
      if (isMountedRef.current) {
        setCameraStarting(false);
      }
    }
  };

  // Switch scan mode watcher
  useEffect(() => {
    if (scanMode === 'camera') {
      startCamera();
    } else {
      stopCamera();
    }
  }, [scanMode]);

  // Handle switching camera device from dropdown
  const handleCameraChange = async (cameraId) => {
    setSelectedCameraId(cameraId);
    await startCamera(cameraId);
  };

  // Shared check-in validation API caller
  const processCheckIn = async ({ qr_token, ticket_code }) => {
    setLoading(true);
    try {
      const res = await attendanceApi.checkIn({
        event_id: Number(eventId),
        qr_token: qr_token || undefined,
        ticket_code: ticket_code || undefined,
      });

      const result = res.data;
      setLastResult(result);

      if (result.success) {
        confetti({
          particleCount: 75,
          spread: 80,
          origin: { y: 0.6 },
        });
        if (onCheckInSuccess) onCheckInSuccess(result);
      }
    } catch (err) {
      setLastResult({
        success: false,
        status: 'SERVER_ERROR',
        message: err.friendlyMessage || 'Check-in validation failed.',
      });
    } finally {
      setLoading(false);
    }
  };

  // Handle Manual Code Submission
  const handleManualSubmit = async (e) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    await processCheckIn({ ticket_code: manualCode.trim().toUpperCase() });
    setManualCode('');
  };

  // Handle QR Image File Upload Scanning
  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileScanning(true);
    try {
      // Ensure instance
      if (!html5QrCodeRef.current) {
        html5QrCodeRef.current = new Html5Qrcode('qr-reader-container');
      } else if (html5QrCodeRef.current.isScanning) {
        await html5QrCodeRef.current.stop();
      }

      const decodedText = await html5QrCodeRef.current.scanFile(file, true);
      if (decodedText) {
        await processCheckIn({ qr_token: decodedText });
      }
    } catch (scanErr) {
      console.warn('File scan error:', scanErr);
      setLastResult({
        success: false,
        status: 'QR_NOT_FOUND',
        message: 'No readable QR code found in the uploaded image. Please try a clearer screenshot or enter the ticket code manually.',
      });
    } finally {
      setFileScanning(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="rounded-2xl glass-card border border-slate-800 p-5 sm:p-6 flex flex-col items-center">
      {/* Mode Switcher Tabs */}
      <div className="flex flex-wrap items-center justify-center gap-2 p-1.5 rounded-xl bg-slate-900 border border-slate-800 mb-6">
        <button
          onClick={() => setScanMode('camera')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
            scanMode === 'camera'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Camera className="w-3.5 h-3.5" />
          Camera Scanner
        </button>

        <button
          onClick={() => setScanMode('upload')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
            scanMode === 'upload'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Upload className="w-3.5 h-3.5" />
          Upload QR Image
        </button>

        <button
          onClick={() => setScanMode('manual')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
            scanMode === 'manual'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Keyboard className="w-3.5 h-3.5" />
          Manual Code
        </button>
      </div>

      {/* CAMERA SCANNER TAB */}
      {scanMode === 'camera' && (
        <div className="w-full max-w-sm flex flex-col items-center mb-6">
          {/* Optional Camera Device Dropdown if multiple webcams available */}
          {cameras.length > 1 && (
            <div className="w-full mb-3 flex items-center gap-2 text-xs">
              <SwitchCamera className="w-4 h-4 text-indigo-400 shrink-0" />
              <select
                value={selectedCameraId}
                onChange={(e) => handleCameraChange(e.target.value)}
                className="flex-1 bg-slate-900 border border-slate-700 text-slate-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-indigo-500"
              >
                {cameras.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label || `Camera ${c.id.substring(0, 5)}...`}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Camera Viewport View */}
          <div
            id="qr-reader-container"
            className="w-full h-72 rounded-2xl overflow-hidden bg-slate-950 border-2 border-dashed border-indigo-500/40 relative flex items-center justify-center shadow-inner"
          >
            {cameraStarting && (
              <div className="text-center p-4 z-10">
                <RefreshCw className="w-8 h-8 text-indigo-400 mx-auto mb-2 animate-spin" />
                <p className="text-xs text-slate-300 font-medium">Opening camera video feed...</p>
                <p className="text-[11px] text-slate-500 mt-1">Please allow camera permissions if prompted</p>
              </div>
            )}
            {!cameraActive && !cameraStarting && !cameraError && (
              <div className="text-center p-4 z-10">
                <Camera className="w-8 h-8 text-indigo-400 mx-auto mb-2 animate-pulse" />
                <p className="text-xs text-slate-400">Initializing camera...</p>
              </div>
            )}
          </div>

          {/* Camera Error / Permission Blocked Card */}
          {cameraError && (
            <div className="mt-3 w-full p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs space-y-2.5">
              <div className="flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <div className="flex-1 leading-relaxed">{cameraError}</div>
              </div>

              <div className="flex items-center gap-2 pt-1 justify-center">
                <button
                  onClick={() => startCamera()}
                  disabled={cameraStarting}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs flex items-center gap-1.5 transition-all shadow-md shadow-indigo-600/30"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${cameraStarting ? 'animate-spin' : ''}`} />
                  Retry Camera
                </button>
                <button
                  onClick={() => setScanMode('upload')}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-xs transition-colors"
                >
                  Upload QR Image
                </button>
              </div>
            </div>
          )}

          {cameraActive && (
            <p className="text-[11px] text-slate-400 text-center mt-2.5 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Camera live. Hold student QR ticket inside the viewfinder.
            </p>
          )}
        </div>
      )}

      {/* UPLOAD QR IMAGE TAB */}
      {scanMode === 'upload' && (
        <div className="w-full max-w-sm mb-6 flex flex-col items-center">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept="image/*"
            className="hidden"
          />

          <div
            onClick={() => fileInputRef.current && fileInputRef.current.click()}
            className="w-full h-56 rounded-2xl border-2 border-dashed border-indigo-500/40 hover:border-indigo-500 bg-slate-950/60 hover:bg-slate-900/60 transition-all flex flex-col items-center justify-center p-6 cursor-pointer group text-center"
          >
            {fileScanning ? (
              <>
                <RefreshCw className="w-10 h-10 text-indigo-400 animate-spin mb-3" />
                <p className="text-xs font-semibold text-slate-200">Decoding QR Code...</p>
                <p className="text-[11px] text-slate-400 mt-1">Verifying student attendance ticket</p>
              </>
            ) : (
              <>
                <Upload className="w-10 h-10 text-indigo-400 group-hover:scale-110 transition-transform mb-3" />
                <p className="text-xs font-semibold text-slate-200">
                  Click to select QR Ticket Image
                </p>
                <p className="text-[11px] text-slate-400 mt-1 max-w-[220px]">
                  Supports PNG, JPG, or screenshots of the passcard QR token
                </p>
              </>
            )}
          </div>
        </div>
      )}

      {/* MANUAL CODE INPUT TAB */}
      {scanMode === 'manual' && (
        <form onSubmit={handleManualSubmit} className="w-full max-w-sm mb-6 space-y-3">
          <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
            Ticket ID Code
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value.toUpperCase())}
              placeholder="e.g. EP-7X9K-42M1"
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 uppercase"
            />
            <button
              type="submit"
              disabled={loading || !manualCode.trim()}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold text-xs transition-all shadow-md shadow-indigo-600/30 shrink-0"
            >
              {loading ? 'Validating...' : 'Check In'}
            </button>
          </div>
          <p className="text-[11px] text-slate-400">
            Enter the 10-character code printed underneath the student's ticket barcode.
          </p>
        </form>
      )}

      {/* Real-time Verification Result Display */}
      {lastResult && (
        <div
          className={`w-full max-w-md p-4 rounded-2xl border transition-all animate-in fade-in slide-in-from-bottom-3 duration-300 ${
            lastResult.status === 'SUCCESS'
              ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-300'
              : lastResult.status === 'ALREADY_CHECKED_IN'
              ? 'bg-amber-950/40 border-amber-500/50 text-amber-300'
              : 'bg-rose-950/40 border-rose-500/50 text-rose-300'
          }`}
        >
          <div className="flex items-start gap-3">
            {lastResult.status === 'SUCCESS' && (
              <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" />
            )}
            {lastResult.status === 'ALREADY_CHECKED_IN' && (
              <AlertTriangle className="w-6 h-6 text-amber-400 shrink-0 mt-0.5" />
            )}
            {lastResult.status !== 'SUCCESS' && lastResult.status !== 'ALREADY_CHECKED_IN' && (
              <XCircle className="w-6 h-6 text-rose-400 shrink-0 mt-0.5" />
            )}
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold uppercase tracking-wider">
                  {lastResult.status}
                </span>
                {lastResult.ticket_code && (
                  <span className="text-[11px] font-mono bg-slate-900/80 px-2 py-0.5 rounded">
                    {lastResult.ticket_code}
                  </span>
                )}
              </div>
              <p className="text-sm font-semibold mt-1">{lastResult.message}</p>
              {lastResult.student_name && (
                <div className="mt-2 text-xs opacity-90 border-t border-current/20 pt-2 flex items-center justify-between">
                  <span>Student: <strong>{lastResult.student_name}</strong></span>
                  {lastResult.checked_in_at && (
                    <span>
                      Time:{' '}
                      {new Date(lastResult.checked_in_at).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

