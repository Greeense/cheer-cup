// Cheer Cup! 안드로이드 앱. 웹 게임 파일(index.html, src, vendor)을 그대로 앱 안에 넣는다.
plugins {
    id("com.android.application")
}

// 게임 파일을 앱에 넣을 자리로 복사한다. 앱을 만들 때마다 저절로 하므로, 게임을 고친 뒤 다시 만들기만 하면 된다.
abstract class CopyGame : DefaultTask() {
    @get:InputFiles
    @get:PathSensitive(PathSensitivity.RELATIVE)
    abstract val game: ConfigurableFileCollection

    @get:Internal
    abstract val root: DirectoryProperty

    @get:OutputDirectory
    abstract val out: DirectoryProperty

    @get:Inject
    abstract val files: FileSystemOperations

    @TaskAction
    fun copy() {
        files.sync {
            from(root) { include("index.html", "src/**", "vendor/**") }
            into(out.dir("game"))
        }
    }
}

val webRoot = rootProject.layout.projectDirectory.dir("..")
val copyGame = tasks.register<CopyGame>("copyGame") {
    root.set(webRoot)
    game.from(webRoot.file("index.html"), webRoot.dir("src"), webRoot.dir("vendor"))
}

android {
    namespace = "io.github.greeense.cheercup"
    compileSdk = 35
    buildToolsVersion = "34.0.0"

    defaultConfig {
        applicationId = "io.github.greeense.cheercup"
        minSdk = 29 // 안드로이드 10 이상
        targetSdk = 35
        versionCode = 2 // 새 APK를 줄 때마다 1씩 올린다
        versionName = "1.1"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            // 이 컴퓨터의 기본 서명(~/.android/debug.keystore)을 쓴다. 서명이 바뀌면 앱을 지우고 다시 깔아야 해서 저장된 방이 사라진다.
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    lint {
        checkReleaseBuilds = false
    }
}

androidComponents {
    onVariants { it.sources.assets?.addGeneratedSourceDirectory(copyGame, CopyGame::out) }
}
