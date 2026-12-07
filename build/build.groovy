def getExtensionVersion() {
  getExtensionPackageProperty('version')
}

def getExtensionName() {
  getExtensionPackageProperty('name')
}

def getExtensionPackageProperty(def property) {
  sh(script: "node -p \"require('./extension/package.json').${property}\"", returnStdout: true).trim()
}

return this
