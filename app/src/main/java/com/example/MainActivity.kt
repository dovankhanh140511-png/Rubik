package com.example

import android.Manifest
import android.annotation.SuppressLint
import android.content.pm.PackageManager
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Scaffold
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.example.ui.theme.MyApplicationTheme
import java.io.ByteArrayInputStream

private const val LOCAL_APP_HOST = "appassets.androidplatform.net"
private const val LOCAL_APP_URL = "https://$LOCAL_APP_HOST/www/index.html"
private val AppBgColor = Color(0xFF0B1120)
private const val APP_BG_HEX = 0xFF0B1120.toInt()

class MainActivity : ComponentActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    enableEdgeToEdge(
      statusBarStyle = SystemBarStyle.dark(APP_BG_HEX),
      navigationBarStyle = SystemBarStyle.dark(APP_BG_HEX),
    )
    setContent {
      MyApplicationTheme(darkTheme = true, dynamicColor = false) {
        Scaffold(
          modifier = Modifier.fillMaxSize(),
          containerColor = AppBgColor,
        ) { innerPadding ->
          Box(
            modifier = Modifier
              .fillMaxSize()
              .background(AppBgColor)
              .padding(innerPadding),
          ) {
            RubikWebViewScreen()
          }
        }
      }
    }
  }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun RubikWebViewScreen() {
  val context = LocalContext.current
  val lifecycleOwner = LocalLifecycleOwner.current
  var pendingPermissionRequest by remember { mutableStateOf<PermissionRequest?>(null) }
  var webViewRef by remember { mutableStateOf<WebView?>(null) }

  val cameraPermissionLauncher = rememberLauncherForActivityResult(
    contract = ActivityResultContracts.RequestPermission(),
  ) { granted ->
    val req = pendingPermissionRequest
    pendingPermissionRequest = null
    if (req != null) {
      if (granted) {
        req.grant(req.resources)
      } else {
        req.deny()
      }
    }
  }

  BackHandler(enabled = webViewRef?.canGoBack() == true) {
    webViewRef?.goBack()
  }

  DisposableEffect(lifecycleOwner) {
    val observer = LifecycleEventObserver { _, event ->
      when (event) {
        Lifecycle.Event.ON_RESUME -> {
          webViewRef?.onResume()
          webViewRef?.resumeTimers()
        }
        Lifecycle.Event.ON_PAUSE -> {
          webViewRef?.pauseTimers()
          webViewRef?.onPause()
        }
        else -> Unit
      }
    }
    lifecycleOwner.lifecycle.addObserver(observer)
    onDispose {
      lifecycleOwner.lifecycle.removeObserver(observer)
      webViewRef?.destroy()
      webViewRef = null
    }
  }

  AndroidView(
    modifier = Modifier
      .fillMaxSize()
      .testTag("rubik_webview"),
    factory = { ctx ->
      WebView(ctx).apply {
        layoutParams = ViewGroup.LayoutParams(
          ViewGroup.LayoutParams.MATCH_PARENT,
          ViewGroup.LayoutParams.MATCH_PARENT,
        )
        setBackgroundColor(APP_BG_HEX)
        setLayerType(View.LAYER_TYPE_HARDWARE, null)
        overScrollMode = View.OVER_SCROLL_NEVER
        isVerticalScrollBarEnabled = false
        isHorizontalScrollBarEnabled = false

        settings.apply {
          javaScriptEnabled = true
          domStorageEnabled = true
          mediaPlaybackRequiresUserGesture = false
          allowFileAccess = false
          allowContentAccess = false
          cacheMode = WebSettings.LOAD_DEFAULT
          textZoom = 100
        }

        webViewClient = object : WebViewClient() {
          override fun shouldInterceptRequest(
            view: WebView?,
            request: WebResourceRequest?,
          ): WebResourceResponse? {
            val uri = request?.url ?: return null
            if (uri.host != LOCAL_APP_HOST) return null
            val assetPath = uri.path?.trimStart('/') ?: return null
            return try {
              val mimeType = when {
                assetPath.endsWith(".html") -> "text/html"
                assetPath.endsWith(".js") -> "application/javascript"
                assetPath.endsWith(".css") -> "text/css"
                assetPath.endsWith(".json") -> "application/json"
                assetPath.endsWith(".svg") -> "image/svg+xml"
                assetPath.endsWith(".png") -> "image/png"
                else -> "application/octet-stream"
              }
              val stream = context.assets.open(assetPath)
              WebResourceResponse(mimeType, "UTF-8", stream)
            } catch (_: Exception) {
              WebResourceResponse(
                "text/plain",
                "UTF-8",
                404,
                "Not Found",
                emptyMap(),
                ByteArrayInputStream(ByteArray(0)),
              )
            }
          }
        }

        webChromeClient = object : WebChromeClient() {
          override fun onPermissionRequest(request: PermissionRequest) {
            val wantsCamera = request.resources.contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)
            if (!wantsCamera) {
              request.deny()
              return
            }
            val hasCamera = ContextCompat.checkSelfPermission(
              ctx,
              Manifest.permission.CAMERA,
            ) == PackageManager.PERMISSION_GRANTED
            if (hasCamera) {
              request.grant(request.resources)
            } else {
              pendingPermissionRequest?.deny()
              pendingPermissionRequest = request
              cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
            }
          }
        }

        webViewRef = this
        loadUrl(LOCAL_APP_URL)
      }
    },
  )
}
